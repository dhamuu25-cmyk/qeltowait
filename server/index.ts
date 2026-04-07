import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import path from 'path';
import dotenv from 'dotenv';
import helmet from 'helmet';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';

// ── Env & Startup Validation ───────────────────────────────────────────────
const envPath = path.resolve(process.cwd(), '.env');
dotenv.config({ path: envPath });

function requireEnv(key: string): string {
  const val = (process.env[key] || '').trim();
  if (!val) {
    console.error(`[FATAL] Missing required env variable: ${key}. Refusing to start.`);
    process.exit(1);
  }
  return val;
}

const JWT_SECRET      = requireEnv('JWT_SECRET');
const MASTER_USER     = requireEnv('MASTER_ADMIN_USER');
const MASTER_PASS     = requireEnv('MASTER_ADMIN_PASS');
const PORT            = parseInt(process.env.PORT || '3001', 10);
const ALLOWED_ORIGIN  = (process.env.CORS_ORIGIN || '*').trim();

console.log('[INIT] Env validated. Starting Qelto Lyne…');

// ── Prisma ─────────────────────────────────────────────────────────────────
const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

// ── Express + HTTP + Socket.io ─────────────────────────────────────────────
const app    = express();
const server = createServer(app);
const io     = new Server(server, { cors: { origin: ALLOWED_ORIGIN } });

// ── Static paths ───────────────────────────────────────────────────────────
const distPath  = path.join(process.cwd(), '..', 'dist');
const indexPath = path.join(distPath, 'index.html');

// ── SRE: Structured Logger ─────────────────────────────────────────────────
function log(level: 'INFO' | 'WARN' | 'ERROR', msg: string, meta?: object) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...meta });
  if (level === 'ERROR') {
    console.error(line);
  } else {
    console.log(line);
  }
}

// ── SRE: Request ID ────────────────────────────────────────────────────────
app.use((req: any, _res, next) => {
  req.requestId = crypto.randomUUID();
  next();
});

// ── Performance & Scaling ──────────────────────────────────────────────────
app.set('trust proxy', 1);
app.use(compression());

// ── Security Hardening ─────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'script-src':  ["'self'", "'unsafe-inline'"],
      'connect-src': ["'self'", 'wss:', 'ws:'],
    },
  },
}));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

// ── CORS ───────────────────────────────────────────────────────────────────
app.use(cors({
  origin: ALLOWED_ORIGIN,
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10kb' }));


// ── Rate Limiting ──────────────────────────────────────────────────────────
const globalLimiter = rateLimit({ windowMs: 15*60*1000, max: 300, standardHeaders: true, legacyHeaders: false });
const authLimiter   = rateLimit({ windowMs: 15*60*1000, max: 20,  standardHeaders: true, legacyHeaders: false });
const bookLimiter   = rateLimit({ windowMs:  5*60*1000, max: 10,  standardHeaders: true, legacyHeaders: false });
app.use('/api/', globalLimiter);
app.use('/api/auth/login',    authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/bookings',      bookLimiter);

// ── Static Frontend ────────────────────────────────────────────────────────
app.use(express.static(distPath));

// ── Health / Readiness ─────────────────────────────────────────────────────
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'connected', time: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'disconnected' });
  }
});



// ── In-Memory SystemConfig Cache (30 s TTL) ────────────────────────────────
let configCache: { data: any; fetchedAt: number } | null = null;
const CONFIG_TTL = 30_000;

async function getSystemConfig() {
  if (configCache && Date.now() - configCache.fetchedAt < CONFIG_TTL) return configCache.data;
  const config = await (prisma as any).systemConfig.findUnique({ where: { id: 1 } });
  configCache = { data: config, fetchedAt: Date.now() };
  return config;
}
function invalidateConfigCache() { configCache = null; }

// ── Validation Schemas ─────────────────────────────────────────────────────
const LoginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(6),
});

const RegisterSchema = z.object({
  email:       z.string().email(),
  password:    z.string().min(6),
  companyName: z.string().min(3).max(100),
  ownerName:   z.string().optional().or(z.literal('')),
  ownerPhone:  z.string().optional().or(z.literal('')),
  ownerEmail:  z.string().optional().or(z.literal('')),
});

const BranchSchema = z.object({
  company_id:            z.string().uuid(),
  slug:                  z.string().min(3).regex(/^[a-z0-9-]+$/),
  name:                  z.string().min(3),
  address:               z.string().optional(),
  active_staff:          z.number().min(1).default(1),
  whatsapp_number:       z.string().optional(),
  manager_name:          z.string().optional(),
  manager_phone:         z.string().optional(),
  manager_email:         z.string().optional(),
  open_time:             z.string().regex(/^\d{2}:\d{2}$/).optional(),
  close_time:            z.string().regex(/^\d{2}:\d{2}$/).optional(),
  service_duration_mins: z.number().min(5).max(120).optional(),
});

const PartialBranchSchema = z.object({
  name:                  z.string().min(3).optional(),
  address:               z.string().optional(),
  active_staff:          z.number().min(1).optional(),
  is_open:               z.boolean().optional(),
  whatsapp_number:       z.string().optional(),
  manager_name:          z.string().optional(),
  manager_phone:         z.string().optional(),
  manager_email:         z.string().optional(),
  open_time:             z.string().regex(/^\d{2}:\d{2}$/).optional(),
  close_time:            z.string().regex(/^\d{2}:\d{2}$/).optional(),
  service_duration_mins: z.number().min(5).max(120).optional(),
});

const BookingSchema = z.object({
  branch_id:     z.string().uuid(),
  customer_name: z.string().min(2).max(80),
  customer_phone: z.preprocess(
    (val) => String(val || '').replace(/\D/g, ''),
    z.string().min(10, 'Phone must have at least 10 digits')
  ),
  type:         z.enum(['walk_in', 'appointment']),
  scheduled_at: z.string().nullable().optional(),
});

const BookingUpdateSchema = z.object({
  status: z.enum(['waiting', 'in_service', 'completed', 'cancelled', 'delayed']).optional(),
  scheduled_at: z.string().nullable().optional(),
  started_at: z.string().nullable().optional(),
});

// ── Auth Middleware ────────────────────────────────────────────────────────
const authenticateToken = async (req: any, res: any, next: any) => {
  const token = (req.headers['authorization'] || '').split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token required' });
  try {
    const user = (jwt as any).verify(token, JWT_SECRET);
    req.user = user;
    if (user.role === 'owner' && user.company_id) {
      const co = await (prisma.company as any).findUnique({ where: { id: user.company_id } });
      if (!co || co.status !== 'approved')
        return res.status(403).json({ error: 'Your enrollment is pending or suspended.' });
    }
    next();
  } catch {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
};

const masterAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const token = (req.headers['authorization'] || '').split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Master token required' });
  try {
    const decoded = (jwt as any).verify(token, JWT_SECRET);
    if (decoded.role !== 'master') throw new Error();
    (req as any).user = decoded;
    next();
  } catch {
    res.status(403).json({ error: 'Invalid or expired Master session' });
  }
};

// ── Socket.io ──────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  socket.on('join_branch', (branchId) => {
    if (branchId) socket.join(`branch_${branchId}`);
  });
});

const broadcastBranchUpdate = (branchId: string, payload?: object) => {
  if (!branchId) return;
  io.to(`branch_${branchId}`).emit('queue_update', { branchId, ...payload });
};

// ── Maintenance Shield ─────────────────────────────────────────────────────
app.use(async (req, res, next) => {
  if (
    req.path.startsWith('/api/admin') || req.path.startsWith('/api/master') ||
    req.path.includes('/api/system-config') || req.path === '/api/health'
  ) return next();
  try {
    const config = await getSystemConfig();
    if (config?.maintenance_mode)
      return res.status(503).json({ error: 'System is currently under maintenance. Please try again later.' });
  } catch (e) { log('WARN', 'Maintenance check failed', { err: String(e) }); }
  next();
});

// ── Auth ───────────────────────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  try {
    const v           = RegisterSchema.parse(req.body);
    const email       = v.email.toLowerCase().trim();
    const companyName = v.companyName.toLowerCase().trim();

    const [existingCo, existingProfile] = await Promise.all([
      prisma.company.findUnique({ where: { name: companyName } }),
      prisma.profile.findUnique({ where: { email } }),
    ]);
    if (existingCo)      return res.status(400).json({ error: `Company "${companyName}" already exists.` });
    if (existingProfile) return res.status(400).json({ error: 'Email already registered.' });

    const hashedPassword = await bcrypt.hash(v.password, 12);

    const company = await (prisma.company as any).create({
      data: { name: companyName, owner_id: 'pending', owner_name: v.ownerName || '',
        owner_phone: v.ownerPhone || '', owner_email: v.ownerEmail || email, status: 'pending' },
    });
    const profile = await prisma.profile.create({
      data: { email, password: hashedPassword, company_id: company.id, role: 'owner' },
    });
    // Update company owner_id now that we have the profile id
    await (prisma.company as any).update({ where: { id: company.id }, data: { owner_id: profile.id } });
    const token = (jwt as any).sign(
      { id: profile.id, email: profile.email, role: profile.role, company_id: profile.company_id },
      JWT_SECRET, { expiresIn: '24h' }
    );
    res.json({ user: profile, token });
  } catch (err: any) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0].message });
    log('ERROR', 'Registration failed', { err: err.message });
    res.status(500).json({ error: `Registration failed: ${err.message}` });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const v       = LoginSchema.parse(req.body);
    const profile = await prisma.profile.findUnique({
      where: { email: v.email.toLowerCase().trim() }, include: { company: true },
    });
    if (!profile?.password || !(await bcrypt.compare(v.password, profile.password)))
      return res.status(401).json({ error: 'Invalid credentials' });

    const co = (profile as any).company;
    if (profile.role === 'owner' && co?.status !== 'approved')
      return res.status(403).json({ error: `Your enrollment is ${co?.status || 'pending'}.` });

    const token = (jwt as any).sign(
      { id: profile.id, email: profile.email, role: profile.role, company_id: profile.company_id },
      JWT_SECRET, { expiresIn: '24h' }
    );
    res.json({ user: profile, token });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0].message });
    res.status(500).json({ error: 'Login failed' });
  }
});

// ── Owner Bootstrap ────────────────────────────────────────────────────────
app.get('/api/owner/bootstrap', authenticateToken, async (req: any, res) => {
  try {
    const profile = await prisma.profile.findUnique({ where: { id: req.user.id }, include: { company: true } });
    if (!profile) return res.status(404).json({ error: 'Profile not found' });
    const branches = await prisma.branch.findMany({ where: { company_id: profile.company_id as string } });
    res.json({ data: { profile, company: (profile as any).company, branches } });
  } catch { res.status(500).json({ error: 'Bootstrap failed' }); }
});

app.get('/api/profiles',  (_req, res) => res.status(403).json({ error: 'Access Denied' }));
app.get('/api/companies', (_req, res) => res.status(403).json({ error: 'Access Denied' }));

// ── Master Login (timing-safe) ─────────────────────────────────────────────
app.post('/api/master/login', (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '').trim();

  const uBuf = Buffer.alloc(128); Buffer.from(username).copy(uBuf);
  const pBuf = Buffer.alloc(128); Buffer.from(password).copy(pBuf);
  const eBuf = Buffer.alloc(128); Buffer.from(MASTER_USER).copy(eBuf);
  const mBuf = Buffer.alloc(128); Buffer.from(MASTER_PASS).copy(mBuf);

  const ok = crypto.timingSafeEqual(uBuf, eBuf) && crypto.timingSafeEqual(pBuf, mBuf)
    && username.length > 0 && password.length > 0;

  if (ok) {
    const token = (jwt as any).sign({ role: 'master', user: username }, JWT_SECRET, { expiresIn: '2h' });
    return res.json({ token });
  }
  log('WARN', 'Failed master login', { ip: req.ip });
  res.status(401).json({ error: 'Master Access Denied' });
});

// ── Master Admin ───────────────────────────────────────────────────────────
app.get('/api/admin/dashboard', masterAuth, async (_req, res) => {
  try {
    const actDate = new Date(); actDate.setDate(actDate.getDate() - 7);
    const [tc,pc,ac,rc,tb,pb,companies,pendingBranches,allBranches,activity,leaderboard,sysConfig,tickets] =
      await Promise.all([
        prisma.company.count(),
        (prisma.company as any).count({ where: { status:'pending' } }),
        (prisma.company as any).count({ where: { status:'approved' } }),
        (prisma.company as any).count({ where: { status:'rejected' } }),
        prisma.branch.count(),
        prisma.branch.count({ where: { company: { status:'pending' } } }),
        prisma.company.findMany({ include: { profiles: true }, orderBy: { name:'asc' } }),
        prisma.branch.findMany({ where: { status:'pending' }, include: { company: { select: { name:true } } } }),
        prisma.branch.findMany({ include: { company: { select: { name:true } } }, orderBy: { status:'asc' } }),
        prisma.booking.findMany({ where: { created_at: { gte: actDate } }, orderBy: { created_at:'desc' }, take:20, include: { branch: { include: { company:true } } } }),
        prisma.company.findMany({ where: { status:'approved' }, include: { branches: { include: { _count: { select: { bookings:true } } } } } }),
        (prisma as any).systemConfig.findFirst({ where: { id:1 } }),
        prisma.supportTicket.findMany({ include: { company: { select: { name:true } } }, orderBy: { created_at:'desc' } }),
      ]);
    const board = (leaderboard as any[]).map((c:any) => ({ id:c.id, name:c.name, totalBranches:c.branches.length, totalBookings:c.branches.reduce((s:number,b:any)=>s+b._count.bookings,0) })).sort((a,b)=>b.totalBookings-a.totalBookings).slice(0,10);
    const trend = await Promise.all(
      Array.from({ length: 7 }).map(async (_, i) => {
        const d = new Date(); d.setDate(d.getDate() - (6 - i)); d.setHours(0, 0, 0, 0);
        const start = new Date(d);
        const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
        const count = await prisma.booking.count({ where: { created_at: { gte: start, lt: end } } });
        return { name: d.toLocaleDateString('en-US', { weekday: 'short' }), bookings: count };
      })
    );
    res.json({ data: { stats:{companies:tc,pendingCompanies:pc,approvedCompanies:ac,rejectedCompanies:rc,branches:tb,pendingBranches:pb}, companies, pendingBranches, allBranches,
      recentActivity:(activity as any[]).map((b:any)=>({ id:b.id,customer_name:b.customer_name,token_number:b.token_number,company_name:b.branch?.company?.name||'Unknown',branch_name:b.branch?.name||'Unknown',type:b.type,status:b.status||'waiting',created_at:b.created_at,action:`New ${b.type} booking by ${b.customer_name}` })),
      leaderboard:board, sysConfig:sysConfig||{maintenance_mode:false}, tickets, trend } });
  } catch (err) { log('ERROR','Master dashboard error',{err:String(err)}); res.status(500).json({ error:'Server error' }); }
});

app.get('/api/admin/stats', masterAuth, async (_req, res) => {
  try {
    const [tc,pc,ac,rc,tb,ab,pb,bk,rbk] = await Promise.all([
      prisma.company.count(),
      (prisma.company as any).count({where:{status:'pending'}}),
      (prisma.company as any).count({where:{status:'approved'}}),
      (prisma.company as any).count({where:{status:'rejected'}}),
      prisma.branch.count(),
      (prisma.branch as any).count({where:{status:'approved'}}),
      (prisma.branch as any).count({where:{status:'pending'}}),
      prisma.booking.count(),
      (prisma.booking as any).count({where:{created_at:{gte:new Date(Date.now()-86400000)}}}),
    ]);
    res.json({ data:{companies:tc,pendingCompanies:pc,approvedCompanies:ac,rejectedCompanies:rc,branches:tb,activeBranches:ab,pendingBranches:pb,bookings:bk,recentBookings:rbk} });
  } catch { res.status(500).json({ error:'Failed' }); }
});

app.get('/api/admin/companies', masterAuth, async (_req, res) => {
  try { res.json({ data: await prisma.company.findMany({ include:{ profiles:true } }) }); }
  catch { res.status(500).json({ error:'Failed' }); }
});

app.get('/api/admin/branches', masterAuth, async (_req, res) => {
  try { res.json({ data: await (prisma.branch as any).findMany({ include:{ company:{ select:{ name:true,status:true } } }, orderBy:{ name:'asc' } }) }); }
  catch { res.status(500).json({ error:'Failed' }); }
});

app.get('/api/admin/pending-branches', masterAuth, async (_req, res) => {
  try { res.json({ data: await (prisma.branch as any).findMany({ where:{ status:'pending' }, include:{ company:true } }) }); }
  catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.patch('/api/admin/branches/:id/toggle', masterAuth, async (req, res) => {
  try {
    const branch = await prisma.branch.findUnique({ where:{ id:String(req.params.id) } });
    if (!branch) return res.status(404).json({ error:'Branch not found' });
    const newStatus = (branch as any).status === 'approved' ? 'suspended' : 'approved';
    await (prisma.branch as any).update({ where:{ id:String(req.params.id) }, data:{ status:newStatus } });
    res.json({ success:true, status:newStatus });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.get('/api/admin/recent-activity', masterAuth, async (_req, res) => {
  try { res.json({ data: await (prisma.booking as any).findMany({ take:20, orderBy:{ created_at:'desc' }, include:{ branch:{ select:{ name:true,slug:true } } } }) }); }
  catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.get('/api/admin/companies/:id/detail', masterAuth, async (req, res) => {
  try {
    const company = await (prisma.company as any).findUnique({ where:{ id:String(req.params.id) }, include:{ branches:{ include:{ _count:{ select:{ bookings:true } } } }, profiles:true } });
    if (!company) return res.status(404).json({ error:'Company not found' });
    res.json({ data:company });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.get('/api/admin/leaderboard', masterAuth, async (_req, res) => {
  try {
    const companies = await (prisma.company as any).findMany({ where:{ status:'approved' }, include:{ branches:{ include:{ _count:{ select:{ bookings:true } } } } } });
    const ranked = (companies as any[]).map((c:any) => ({ id:c.id,name:c.name,owner_name:c.owner_name, branchCount:c.branches.length, totalBookings:c.branches.reduce((s:number,b:any)=>s+b._count.bookings,0) })).sort((a,b)=>b.totalBookings-a.totalBookings);
    res.json({ data:ranked });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

const buildWALink = (phone: string, msg: string) => phone ? `https://wa.me/${phone.replace(/[^0-9]/g,'')}?text=${encodeURIComponent(msg)}` : null;

app.post('/api/admin/companies/:id/approve', masterAuth, async (req, res) => {
  try {
    const co = await (prisma.company as any).update({ where:{ id:String(req.params.id) }, data:{ status:'approved' } });
    res.json({ success:true, whatsapp:buildWALink(co.owner_phone,`Hello ${co.owner_name||'there'}, your business "${co.name}" has been approved on Qelto Lyne! Welcome aboard!`) });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.post('/api/admin/companies/:id/reject', masterAuth, async (req, res) => {
  try {
    const reason = String(req.body.reason||'Your application did not meet our requirements.');
    const co = await (prisma.company as any).update({ where:{ id:String(req.params.id) }, data:{ status:'rejected' } });
    res.json({ success:true, whatsapp:buildWALink(co.owner_phone,`Hello ${co.owner_name||'there'}, your enrollment for "${co.name}" has been declined. Reason: ${reason}.`) });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.post('/api/admin/branches/:id/approve', masterAuth, async (req, res) => {
  try {
    const b = await (prisma.branch as any).update({ where:{ id:String(req.params.id) }, data:{ status:'approved' } });
    res.json({ success:true, whatsapp:buildWALink(b.manager_phone,`Hello ${b.manager_name||'there'}, your branch "${b.name}" on Qelto Lyne is now active! Congratulations!`) });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.post('/api/admin/branches/:id/reject', masterAuth, async (req, res) => {
  try {
    const reason = String(req.body.reason||'This location did not meet platform requirements.');
    const b = await (prisma.branch as any).update({ where:{ id:String(req.params.id) }, data:{ status:'rejected' } });
    res.json({ success:true, whatsapp:buildWALink(b.manager_phone,`Hello ${b.manager_name||'there'}, your branch "${b.name}" has been declined. Reason: ${reason}.`) });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.delete('/api/admin/companies/:id', masterAuth, async (req, res) => {
  try {
    const id = String(req.params.id);
    await prisma.booking.deleteMany({ where:{ branch:{ company_id:id } } });
    await prisma.branch.deleteMany({ where:{ company_id:id } });
    await (prisma as any).supportTicket?.deleteMany({ where:{ company_id:id } });
    await prisma.company.delete({ where:{ id } });
    res.json({ success:true });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.delete('/api/admin/branches/:id', masterAuth, async (req, res) => {
  try {
    const id = String(req.params.id);
    await prisma.booking.deleteMany({ where:{ branch_id:id } });
    await prisma.branch.delete({ where:{ id } });
    res.json({ success:true });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.post('/api/admin/users/reset-password', masterAuth, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email||!password) return res.status(400).json({ error:'Email and password required' });
    await prisma.profile.update({ where:{ email:email.toLowerCase().trim() }, data:{ password:await bcrypt.hash(password,12) } });
    res.json({ success:true });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.post('/api/admin/impersonate/:id', masterAuth, async (req, res) => {
  try {
    const company = await (prisma.company as any).findUnique({ where:{ id:String(req.params.id) }, include:{ profiles:true } });
    if (!company || company.profiles.length === 0) return res.status(404).json({ error:'Profile not found' });
    const profile = company.profiles[0];
    const token = (jwt as any).sign(
      { id: profile.id, email: profile.email, role: profile.role, company_id: profile.company_id },
      JWT_SECRET, { expiresIn: '1h' }
    );
    res.json({ token, user: profile });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

app.patch('/api/admin/branches/:id/pause', masterAuth, async (req, res) => {
  try {
    const branch = await prisma.branch.findUnique({ where:{ id:String(req.params.id) } });
    if (!branch) return res.status(404).json({ error:'Branch not found' });
    const updated = await (prisma.branch as any).update({ where:{ id:String(req.params.id) }, data:{ is_open: !(branch as any).is_open } });
    broadcastBranchUpdate(updated.id);
    res.json({ success:true, is_open: updated.is_open });
  } catch (err:any) { res.status(500).json({ error:'Failed', details:err.message }); }
});

// ── Intelligence (fixed N+1 → single query) ────────────────────────────────
app.get('/api/admin/intelligence', masterAuth, async (_req, res) => {
  try {
    const allBookings = await prisma.booking.findMany({
      select: { created_at:true, branch:{ select:{ company_id:true, company:{ select:{ name:true } } } } },
    });

    const heatmap: Record<number, Record<number, number>> = {};
    const companyMap: Record<string,{name:string;total:number;recent:number}> = {};
    const sevenAgo = Date.now() - 7*86400000;

    allBookings.forEach((b) => {
      const d = new Date(b.created_at);
      const day = d.getDay(), hour = d.getHours();
      if (!heatmap[day]) heatmap[day] = {};
      heatmap[day][hour] = (heatmap[day][hour]||0)+1;

      const cid  = (b.branch as any)?.company_id;
      const name = (b.branch as any)?.company?.name||'Unknown';
      if (!cid) return;
      if (!companyMap[cid]) companyMap[cid] = { name, total:0, recent:0 };
      companyMap[cid].total++;
      if (d.getTime() > sevenAgo) companyMap[cid].recent++;
    });

    const companyUsage = Object.entries(companyMap).map(([id,c]) => ({
      id, name:c.name, bookings:c.total, revenue:c.total*15, isAtRisk:c.total>0&&c.recent===0,
    })).sort((a,b)=>b.bookings-a.bookings);

    res.json({ data:{ heatmap, companyUsage } });
  } catch { res.status(500).json({ error:'Failed' }); }
});

// ── Tickets ────────────────────────────────────────────────────────────────
app.get('/api/admin/tickets', masterAuth, async (_req, res) => {
  try { res.json({ data: await prisma.supportTicket.findMany({ include:{ company:{ select:{ name:true,owner_name:true,owner_phone:true } } }, orderBy:{ created_at:'desc' } }) }); }
  catch { res.status(500).json({ error:'Failed' }); }
});

app.patch('/api/admin/tickets/:id', masterAuth, async (req, res) => {
  try { res.json({ data: await prisma.supportTicket.update({ where:{ id:String(req.params.id) }, data:{ status:req.body.status } }) }); }
  catch { res.status(500).json({ error:'Update failed' }); }
});

app.post('/api/tickets', authenticateToken, async (req:any, res) => {
  try {
    const { subject, message } = req.body;
    if (!subject||!message) return res.status(400).json({ error:'Missing fields' });
    res.json({ data: await prisma.supportTicket.create({ data:{ company_id:req.user.company_id, subject:String(subject), message:String(message) } }) });
  } catch { res.status(500).json({ error:'Ticket creation failed' }); }
});

// ── Broadcast ──────────────────────────────────────────────────────────────
app.post('/api/admin/broadcast', masterAuth, async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) return res.status(400).json({ error:'Message required' });
    const companies = await prisma.company.findMany({ where:{ status:'approved' }, select:{ owner_name:true,owner_phone:true,name:true } });
    const links = companies.filter(c=>c.owner_phone).map(c => {
      const phone = c.owner_phone!.replace(/[^0-9]/g,'');
      const text  = message.replace(/{owner}/g,c.owner_name||'Partner').replace(/{company}/g,c.name);
      return { name:c.name, owner:c.owner_name, url:`https://wa.me/${phone}?text=${encodeURIComponent(text)}` };
    });
    res.json({ data:links });
  } catch { res.status(500).json({ error:'Broadcast failed' }); }
});

// ── System Config ──────────────────────────────────────────────────────────
app.get('/api/system-config', async (_req, res) => {
  try { res.json({ data: await getSystemConfig() }); }
  catch { res.status(500).json({ error:'Config error' }); }
});

app.patch('/api/admin/system-config', masterAuth, async (req, res) => {
  try {
    const config = await (prisma as any).systemConfig.update({ where:{ id:1 }, data:req.body });
    invalidateConfigCache();
    res.json({ data:config });
  } catch { res.status(500).json({ error:'Failed' }); }
});

// ── Branches ───────────────────────────────────────────────────────────────
app.get('/api/branches', async (req:any, res) => {
  try {
    const { slug } = req.query;
    if (slug) {
      const branch = await prisma.branch.findUnique({ where:{ slug:String(slug) }, include:{ company:{ select:{ name:true } } } });
      return res.json({ data:branch?[branch]:[] });
    }
    let company_id: string|undefined;
    const authHeader = req.headers['authorization'];
    if (authHeader) {
      try {
        const user = (jwt as any).verify(authHeader.split(' ')[1], JWT_SECRET);
        if (user.role==='owner') company_id = user.company_id;
      } catch {}
    }
    if (req.query.company_id) company_id = String(req.query.company_id);
      const branches = await prisma.branch.findMany({
      where: company_id ? { company_id } : { status:'approved', company:{ status:'approved' } },
      orderBy:{ name:'asc' }, include:{ company:{ select:{ name:true } } },
    });
      res.json({ data:branches });
  } catch { res.status(500).json({ error:'Failed' }); }
});

app.get('/api/branches/:id/smart-time', authenticateToken, async (req:any, res) => {
  try {
    const branchId = req.params.id;
    // Get last 50 completed bookings with duration
    const bookings = await prisma.booking.findMany({
      where: { branch_id: branchId, status: 'completed', started_at: { not: null } },
      orderBy: { updated_at: 'desc' },
      take: 50
    });
    
    if (bookings.length === 0) {
      return res.json({ data: { avg_duration: 15, sample_size: 0 } }); // Default 15 mins
    }
    
    const totalDuration = bookings.reduce((acc, b) => {
      const dur = (b.updated_at.getTime() - b.started_at!.getTime()) / 60000;
      return acc + (dur > 0 ? dur : 15);
    }, 0);
    
    res.json({ data: { avg_duration: Math.round(totalDuration / bookings.length), sample_size: bookings.length } });
  } catch { res.status(500).json({ error: 'Failed to calculate smart time' }); }
});

app.post('/api/branches', authenticateToken, async (req:any, res) => {
  try {
    const v = BranchSchema.parse(req.body);
    if (req.user.role!=='master' && req.user.company_id!==v.company_id)
      return res.status(403).json({ error:'You can only create branches for your own company' });
    const co = await (prisma.company as any).findUnique({ where:{ id:v.company_id } });
    if (!co) return res.status(404).json({ error:'Company not found' });
    if (co.status!=='approved') return res.status(403).json({ error:'Company enrollment not yet approved.' });
    if (await prisma.branch.findUnique({ where:{ slug:v.slug } }))
      return res.status(400).json({ error:'URL Slug already in use' });
    const count = await prisma.branch.count({ where:{ company_id:v.company_id } });
    const branch = await (prisma.branch as any).create({ data:{ ...v, status:count===0?'approved':'pending' } });
    broadcastBranchUpdate(branch.id);
    res.json({ data:[branch], status:branch.status });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error:err.issues[0].message });
    res.status(500).json({ error:'Failed' });
  }
});

app.patch('/api/branches/:id', authenticateToken, async (req:any, res) => {
  try {
    const id     = req.params.id;
    const branch = await prisma.branch.findUnique({ where:{ id } });
    if (!branch) return res.status(404).json({ error:'Branch not found' });
    if (req.user.role!=='master' && req.user.company_id!==branch.company_id)
      return res.status(403).json({ error:'Forbidden' });
    const safeData = PartialBranchSchema.parse(req.body);
    const updated  = await prisma.branch.update({ where:{ id }, data:safeData });
    broadcastBranchUpdate(updated.id);
    res.json({ data:[updated] });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error:err.issues[0].message });
    res.status(500).json({ error:'Failed' });
  }
});

// ── Bookings ───────────────────────────────────────────────────────────────
app.get('/api/bookings/track/:ref', async (req, res) => {
  try {
    const booking = await prisma.booking.findFirst({ where:{ booking_ref:String(req.params.ref).toUpperCase() }, include:{ branch:{ include:{ company:true } } } });
    if (!booking) return res.status(404).json({ error:'Booking not found' });
    res.json({ data:booking });
  } catch { res.status(500).json({ error:'Failed' }); }
});

app.get('/api/bookings', async (req:any, res) => {
  try {
    const branch_id = req.query.branch_id ? String(req.query.branch_id) : undefined;
    if (!branch_id) return res.status(400).json({ error:'branch_id is required' });
    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate   = req.query.endDate   ? new Date(String(req.query.endDate))   : undefined;
    const where: any = { branch_id };
    if (startDate||endDate) where.OR = [{ created_at:{ gte:startDate,lte:endDate } },{ scheduled_at:{ gte:startDate,lte:endDate } }];
    res.json({ data: await prisma.booking.findMany({ where, orderBy:{ created_at:'asc' } }) });
  } catch { res.status(500).json({ error:'Failed' }); }
});

app.post('/api/bookings', async (req, res) => {
  try {
    const v      = BookingSchema.parse(req.body);

    if (v.type === 'appointment' && v.scheduled_at) {
      // Treat the incoming scheduled_at (YYYY-MM-DDTHH:mm:00) as IST time (+05:30)
      const scheduledTimeMs = new Date(`${v.scheduled_at}+05:30`).getTime();
      const twoHoursFromNow = Date.now() + 2 * 60 * 60 * 1000;
      if (scheduledTimeMs < twoHoursFromNow) {
        return res.status(400).json({ error: 'Appointments must be scheduled at least 2 hours in advance.' });
      }
    }

    const branch = await prisma.branch.findUnique({ where:{ id:v.branch_id } });
    if (!branch) return res.status(404).json({ error:'Branch not found' });
    if (!branch.is_open && v.type==='walk_in') return res.status(400).json({ error:'Branch is closed for walk-ins' });

    const updated     = await prisma.branch.update({ where:{ id:v.branch_id }, data:{ last_token:{ increment:1 } } });
    const booking_ref = crypto.randomBytes(4).toString('hex').toUpperCase();

    const booking = await prisma.booking.create({
      data: { branch_id:v.branch_id, customer_name:v.customer_name, customer_phone:v.customer_phone,
        type:v.type, status:'waiting', scheduled_at:v.scheduled_at?new Date(v.scheduled_at):null,
        token_number:updated.last_token, booking_ref },
    });
    broadcastBranchUpdate(booking.branch_id, { type:'new_booking', booking_type:v.type });
    res.json({ data:[booking] });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error:err.issues[0].message });
    res.status(500).json({ error:'Failed to create booking' });
  }
});

// ── FIXED: Authenticated booking mutations ─────────────────────────────────
app.patch('/api/bookings/:id', authenticateToken, async (req:any, res) => {
  try {
    const id      = req.params.id;
    const booking = await prisma.booking.findUnique({ where:{ id }, include:{ branch:true } });
    if (!booking) return res.status(404).json({ error:'Booking not found' });
    if (req.user.role!=='master' && req.user.company_id!==(booking.branch as any).company_id)
      return res.status(403).json({ error:'Forbidden' });
    const safeData = BookingUpdateSchema.parse(req.body);
    
    // Auto-record started_at when moving to in_service
    if (safeData.status === 'in_service' && !booking.started_at) {
      (safeData as any).started_at = new Date();
    }
    
    const updated  = await prisma.booking.update({ where:{ id }, data:safeData });
    broadcastBranchUpdate(updated.branch_id, { type:'booking_updated', bookingId:id, status:safeData.status });
    res.json({ data:[updated] });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error:err.issues[0].message });
    res.status(500).json({ error:'Failed to update booking' });
  }
});

app.delete('/api/bookings/:id', authenticateToken, async (req:any, res) => {
  try {
    const id      = req.params.id;
    const booking = await prisma.booking.findUnique({ where:{ id }, include:{ branch:true } });
    if (!booking) return res.status(404).json({ error:'Not found' });
    if (req.user.role!=='master' && req.user.company_id!==(booking.branch as any).company_id)
      return res.status(403).json({ error:'Forbidden' });
    await prisma.booking.delete({ where:{ id } });
    broadcastBranchUpdate(booking.branch_id, { type:'booking_deleted', bookingId:id });
    res.json({ data:null });
  } catch { res.status(500).json({ error:'Failed to delete booking' }); }
});

// ── SPA Catch-all (Express 4 compatible) ─────────────────────────────────
app.use((req: express.Request, res: express.Response) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'API route not found' });
  res.sendFile(indexPath);
});

// ── Auto-Cleanup (preserves future appointments) ───────────────────────────
const startAutoCleanup = () => {
  const purge = async () => {
    try {
      const cutoff = new Date(); cutoff.setDate(cutoff.getDate()-4);
      const result = await prisma.booking.deleteMany({
        where: { created_at:{ lt:cutoff }, OR:[{ scheduled_at:null },{ scheduled_at:{ lt:new Date() } }] },
      });
      if (result.count>0) log('INFO','Auto-cleanup complete',{ purged:result.count });
    } catch (err) { log('ERROR','Auto-cleanup failed',{ err:String(err) }); }
  };
  purge();
  setInterval(purge, 24*60*60*1000);
};

// ── Daily IST Midnight Token Reset ─────────────────────────────────────────
const scheduleTokenReset = () => {
  const reset = async () => {
    try {
      const r = await prisma.branch.updateMany({ data:{ last_token:0 } });
      log('INFO','Daily token reset complete',{ branches:r.count });
    } catch (err) { log('ERROR','Token reset failed',{ err:String(err) }); }
  };

  const msUntilISTMidnight = () => {
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const nowIST = new Date(Date.now() + IST_OFFSET_MS);
    // next midnight in IST = tomorrow at 00:00:00 IST = tomorrow 18:30 UTC
    const tomorrowIST = new Date(nowIST);
    tomorrowIST.setUTCHours(0, 0, 0, 0);
    tomorrowIST.setUTCDate(tomorrowIST.getUTCDate() + 1);
    // convert back to real ms from now
    return tomorrowIST.getTime() - IST_OFFSET_MS - Date.now();
  };

  setTimeout(async () => { await reset(); setInterval(reset, 24*60*60*1000); }, msUntilISTMidnight());
};

// ── Server Start ───────────────────────────────────────────────────────────
server.listen(PORT, async () => {
  log('INFO','Qelto Lyne online',{ port:PORT, cors:ALLOWED_ORIGIN });
  try {
    if (!await (prisma as any).systemConfig.findUnique({ where:{ id:1 } })) {
      await (prisma as any).systemConfig.create({ data:{ id:1, maintenance_mode:false } });
      log('INFO','SystemConfig initialized');
    }
  } catch (e) { log('ERROR','Config init failed',{ err:String(e) }); }
  startAutoCleanup();
  scheduleTokenReset();
});

// ── SRE: Graceful Shutdown ─────────────────────────────────────────────────
const shutdown = async (signal: string) => {
  log('INFO',`${signal} received — shutting down gracefully`);
  server.close(async () => {
    await prisma.$disconnect();
    log('INFO','Server closed. DB disconnected.');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000);
};

process.on('SIGTERM', ()=>shutdown('SIGTERM'));
process.on('SIGINT',  ()=>shutdown('SIGINT'));
process.on('unhandledRejection', (r)=>log('ERROR','Unhandled rejection',{ reason:String(r) }));
process.on('uncaughtException',  (e)=>{ log('ERROR','Uncaught exception',{ err:e.message }); process.exit(1); });
