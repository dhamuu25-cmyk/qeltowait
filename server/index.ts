import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import path from 'path';
import dotenv from 'dotenv';
import helmet from 'helmet';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
const envPath = path.resolve(process.cwd(), '.env');
console.log(`[INIT] Loading env from: ${envPath}`);
dotenv.config({ path: envPath });

const mUser = (process.env.MASTER_ADMIN_USER || '').trim();
const mPass = (process.env.MASTER_ADMIN_PASS || '').trim();
console.log('[INIT] Master Verification Check:', {
    user: mUser ? `Valid (${mUser.length} chars)` : 'MISSING',
    pass: mPass ? `Valid (${mPass.length} chars)` : 'MISSING'
});

const prisma = new PrismaClient();
const app = express();
const server = createServer(app);

// ── Performance & Scaling ───────────────────
app.set('trust proxy', 1); // For Render deployment
app.use(compression());

// ── Security Hardening ─────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "script-src": ["'self'", "'unsafe-inline'", "https://*.supabase.co"],
      "connect-src": ["'self'", "https://*.supabase.co", "wss://*.supabase.co"],
    },
  },
}));

// ── Rate Limiting ──────────────────────────────
const globalLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });

// ── Validation Schemas ─────────────────────
const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const phoneField = z.preprocess(
  (val) => String(val || '').replace(/\D/g, ''),
  z.string().min(10, 'Phone must have at least 10 digits')
);

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  companyName: z.string().min(3),
  ownerName: z.string().optional().or(z.literal('')),
  ownerPhone: z.string().optional().or(z.literal('')),
  ownerEmail: z.string().optional().or(z.literal('')),
});

const BranchSchema = z.object({
  company_id: z.string().uuid(),
  slug: z.string().min(3).regex(/^[a-z0-9-]+$/),
  name: z.string().min(3),
  address: z.string().optional(),
  active_staff: z.number().min(1).default(1),
  whatsapp_number: z.string().optional(),
  manager_name: z.string().optional(),
  manager_phone: z.string().optional(),
  manager_email: z.string().optional(),
});

const BookingSchema = z.object({
  branch_id: z.string().uuid(),
  customer_name: z.string().min(2),
  customer_phone: phoneField,
  type: z.enum(['walk_in', 'appointment']),
  scheduled_at: z.string().nullable().optional(),
});

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-for-dev-only-change-in-prod';

// ── Auth Middleware ────────────────────────
const authenticateToken = async (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Access token required' });

  try {
    const user = (jwt as any).verify(token, JWT_SECRET);
    req.user = user;

    // Real-time Session Control: Verify company status
    // Fail-open if DB is temporarily unreachable (Supabase cold-start)
    if (user.role === 'owner' && user.company_id) {
       try {
         const company = await (prisma.company as any).findUnique({
           where: { id: user.company_id }
         });
         if (company && company.status !== 'approved') {
           return res.status(403).json({ error: 'Your enrollment is pending or suspended.' });
         }
       } catch (_dbErr) {
         // DB temporarily unreachable — trust the JWT and proceed
       }
    }

    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
};

const io = new Server(server, {
  cors: { origin: '*' }
});

// Custom security headers middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

app.use(cors({
  origin: '*', // For POC/LAN access. In production, restrict to specific domains.
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Serve static files from the frontend build
const distPath = path.join(process.cwd(), '..', 'dist'); 
app.use(express.static(distPath));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString(), db: 'connected' });
});

// Apply rate limiters
app.use('/api/', globalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Broadcast queue update to specific branch room
const broadcastBranchUpdate = (branchId: string) => {
  if (!branchId) return;
  io.to(`branch_${branchId}`).emit('queue_update', { branchId });
};

io.on('connection', (socket) => {
  socket.on('join_branch', (branchId) => {
    if (!branchId) return;
    socket.join(`branch_${branchId}`);
  });
});

// ── Auth Endpoints (Simplified for POC) ──────────────────────────
app.post('/api/auth/register', async (req, res) => {
  try {
    const validated = RegisterSchema.parse(req.body);
    const email = validated.email.toLowerCase().trim();
    const companyName = validated.companyName.toLowerCase().trim();

    const existingCompany = await prisma.company.findUnique({
      where: { name: companyName }
    });
    if (existingCompany) return res.status(400).json({ error: `Company "${companyName}" already exists.` });

    const existingProfile = await prisma.profile.findUnique({ where: { email } });
    if (existingProfile) return res.status(400).json({ error: 'Email already registered.' });

    const userId = 'usr_' + Math.random().toString(36).substring(2, 14);
    const hashedPassword = await bcrypt.hash(validated.password, 10);

    const company = await (prisma.company as any).create({
      data: { 
        name: companyName, 
        owner_id: userId,
        owner_name: validated.ownerName || '',
        owner_phone: validated.ownerPhone || '',
        owner_email: validated.ownerEmail || email,
        status: 'pending'
      }
    });

    const profile = await prisma.profile.create({
      data: { id: userId, email, password: hashedPassword, company_id: company.id, role: 'owner' }
    });

    const token = jwt.sign(
      { id: profile.id, email: profile.email, role: profile.role, company_id: profile.company_id },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ user: profile, token });
  } catch (err: any) {
    console.error('Registration CRITICAL ERROR:', {
      message: err.message,
      code: err.code,
      stack: err.stack,
      meta: err.meta
    });
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0].message });
    res.status(500).json({ error: 'Registration failed. Please check your details and try again.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const validated = LoginSchema.parse(req.body);
    const profile = await prisma.profile.findUnique({ 
      where: { email: validated.email.toLowerCase().trim() },
      include: { company: true }
    });
    if (!profile) return res.status(401).json({ error: 'Invalid credentials' });

    if (profile.password) {
      const isMatch = await bcrypt.compare(validated.password, profile.password);
      if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });
    } else {
      return res.status(401).json({ error: 'Account requires a password reset.' });
    }

    const company = (profile as any).company;
    if (profile.role === 'owner' && company?.status !== 'approved') {
      return res.status(403).json({ error: `Your enrollment is ${company?.status || 'pending'}.` });
    }

    const token = (jwt as any).sign(
      { id: profile.id, email: profile.email, role: profile.role, company_id: profile.company_id },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ user: profile, token });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0].message });
    res.status(500).json({ error: 'Login failed' });
  }
});



// ── Dashboard Bootstrap (High Performance) ──────────────────────
app.get('/api/owner/bootstrap', authenticateToken, async (req: any, res) => {
  try {
    const profile = await prisma.profile.findUnique({
      where: { id: req.user.id },
      include: { company: true }
    });
    if (!profile) return res.status(404).json({ error: 'Profile not found' });
    
    const branches = await prisma.branch.findMany({
      where: { company_id: profile.company_id as string }
    });

    res.json({ 
      data: { 
        profile, 
        company: (profile as any).company,
        branches 
      } 
    });
  } catch (err) {
    res.status(500).json({ error: 'Bootstrap failed' });
  }
});

// Restricted global endpoints
app.get('/api/profiles', (req, res) => res.status(403).json({ error: 'Access Denied' }));
app.get('/api/companies', (req, res) => res.status(403).json({ error: 'Access Denied' }));

// ── Master Admin Endpoints (High Security) ──────────────────────
app.post('/api/master/login', (req, res) => {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '').trim();
    const envUser = (process.env.MASTER_ADMIN_USER || '').trim();
    const envPass = (process.env.MASTER_ADMIN_PASS || '').trim();
    
    if (username === envUser && password === envPass && envUser !== '') {
        const token = jwt.sign(
          { role: 'master', user: username },
          JWT_SECRET,
          { expiresIn: '2h' } // Short expiry for master admin
        );
        return res.json({ token });
    }
    
    res.status(401).json({ error: 'Master Access Denied' });
});

// Middleware for Admin Endpoints
const masterAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: 'Master token required' });

    try {
        const decoded = (jwt as any).verify(token, JWT_SECRET);
        if (decoded.role !== 'master') throw new Error('Not master');
        (req as any).user = decoded;
        next();
    } catch (err) {
        res.status(403).json({ error: 'Invalid or expired Master session' });
    }
};

app.get('/api/admin/dashboard', masterAuth, async (req, res) => {
  try {
    const actDate = new Date(); actDate.setDate(actDate.getDate() - 7);

    const [
      tc, pc, ac, rc, tb, pb,
      companies,
      pendingBranches,
      allBranches,
      activity,
      leaderboard,
      sysConfig,
      tickets
    ] = await Promise.all([
      prisma.company.count(),
      (prisma.company as any).count({ where: { status: 'pending' } }),
      (prisma.company as any).count({ where: { status: 'approved' } }),
      (prisma.company as any).count({ where: { status: 'rejected' } }),
      prisma.branch.count(),
      prisma.branch.count({ where: { company: { status: 'pending' } } }),
      prisma.company.findMany({ include: { profiles: true }, orderBy: { name: 'asc' } }),
      prisma.branch.findMany({ where: { status: 'pending' }, include: { company: { select: { name: true } } } }),
      prisma.branch.findMany({ include: { company: { select: { name: true } } }, orderBy: { status: 'asc' } }),
      prisma.booking.findMany({ where: { created_at: { gte: actDate } }, orderBy: { created_at: 'desc' }, take: 20, include: { branch: { include: { company: true } } } }),
      prisma.company.findMany({ where: { status: 'approved' }, include: { branches: { include: { _count: { select: { bookings: true } } } } } }),
      prisma.systemConfig.findFirst({ where: { id: 1 } }),
      prisma.supportTicket.findMany({ include: { company: { select: { name: true } } }, orderBy: { created_at: 'desc' } })
    ]);

    const stats_result = {
      companies: tc, pendingCompanies: pc, approvedCompanies: ac, rejectedCompanies: rc,
      branches: tb, pendingBranches: pb
    };

    const board = leaderboard.map(c => {
      const tbk = c.branches.reduce((sum, b) => sum + b._count.bookings, 0);
      return { id: c.id, name: c.name, totalBranches: c.branches.length, totalBookings: tbk };
    }).sort((a, b) => b.totalBookings - a.totalBookings).slice(0, 10);

    const mappedActivity = activity.map((b: any) => ({
      id: b.id, company_name: b.branch?.company?.name || 'Unknown', branch_name: b.branch?.name || 'Unknown',
      type: b.type, created_at: b.created_at, action: `New ${b.type} booking by ${b.customer_name}`
    }));

    res.json({
      data: {
        stats: stats_result,
        companies,
        pendingBranches,
        allBranches,
        recentActivity: mappedActivity,
        leaderboard: board,
        sysConfig: sysConfig || { maintenance_mode: false },
        tickets
      }
    });
  } catch (err) {
    console.error('Master Dashboard Error:', err);
    res.status(500).json({ error: 'Server error fetching dashboard data' });
  }
});

app.get('/api/admin/stats', masterAuth, async (req, res) => {
  try {
    const [
      totalCompanies, pendingCompanies, approvedCompanies, rejectedCompanies,
      totalBranches, activeBranches, pendingBranches,
      totalBookings, recentBookings
    ] = await Promise.all([
      prisma.company.count(),
      (prisma.company as any).count({ where: { status: 'pending' } }),
      (prisma.company as any).count({ where: { status: 'approved' } }),
      (prisma.company as any).count({ where: { status: 'rejected' } }),
      prisma.branch.count(),
      (prisma.branch as any).count({ where: { status: 'approved' } }),
      (prisma.branch as any).count({ where: { status: 'pending' } }),
      prisma.booking.count(),
      (prisma.booking as any).count({ 
        where: { created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
      })
    ]);
    res.json({ data: { 
      companies: totalCompanies, pendingCompanies, approvedCompanies, rejectedCompanies,
      branches: totalBranches, activeBranches, pendingBranches,
      bookings: totalBookings, recentBookings
    }});
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/admin/companies', masterAuth, async (req, res) => {
  try {
    const companies = await prisma.company.findMany({
      include: { profiles: true }
    });
    res.json({ data: companies });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/admin/branches', masterAuth, async (req, res) => {
  try {
    const branches = await (prisma.branch as any).findMany({
      include: { company: { select: { name: true, status: true } } },
      orderBy: { name: 'asc' }
    });
    res.json({ data: branches });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/admin/pending-branches', masterAuth, async (req, res) => {
  try {
    const branches = await (prisma.branch as any).findMany({
      where: { status: 'pending' },
      include: { company: true }
    });
    res.json({ data: branches });
  } catch (err: any) {
    console.error('[ADMIN ERROR] Failed to fetch pending branches:', err.message);
    res.status(500).json({ error: 'Failed' });
  }
});

// Toggle branch suspend/activate
app.patch('/api/admin/branches/:id/toggle', masterAuth, async (req, res) => {
  try {
    const id = String(req.params.id);
    const branch = await prisma.branch.findUnique({ where: { id } });
    if (!branch) return res.status(404).json({ error: 'Branch not found' });
    const newStatus = (branch as any).status === 'approved' ? 'suspended' : 'approved';
    await (prisma.branch as any).update({ where: { id }, data: { status: newStatus } });
    res.json({ success: true, status: newStatus });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed' });
  }
});

// Recent activity feed
app.get('/api/admin/recent-activity', masterAuth, async (req, res) => {
  try {
    const bookings = await (prisma.booking as any).findMany({
      take: 20,
      orderBy: { created_at: 'desc' },
      include: { branch: { select: { name: true, slug: true } } }
    });
    res.json({ data: bookings });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed' });
  }
});

// Company drilldown - get company with all branches + booking count
app.get('/api/admin/companies/:id/detail', masterAuth, async (req, res) => {
  try {
    const id = String(req.params.id);
    const company = await (prisma.company as any).findUnique({
      where: { id },
      include: { branches: { include: { _count: { select: { bookings: true } } } }, profiles: true }
    });
    if (!company) return res.status(404).json({ error: 'Company not found' });
    res.json({ data: company });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed' });
  }
});

// Leaderboard - top companies by booking count
app.get('/api/admin/leaderboard', masterAuth, async (req, res) => {
  try {
    const companies = await (prisma.company as any).findMany({
      where: { status: 'approved' },
      include: { branches: { include: { _count: { select: { bookings: true } } } } }
    });
    const ranked = companies.map((c: any) => ({
      id: c.id, name: c.name, owner_name: c.owner_name,
      branchCount: c.branches.length,
      totalBookings: c.branches.reduce((sum: number, b: any) => sum + b._count.bookings, 0)
    })).sort((a: any, b: any) => b.totalBookings - a.totalBookings);
    res.json({ data: ranked });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed' });
  }
});

// Reject company with reason (generates WhatsApp link)
app.post('/api/admin/companies/:id/reject', masterAuth, async (req, res) => {
  try {
    const id = String(req.params.id);
    const reason = String(req.body.reason || 'Your application did not meet our current requirements.');
    const company = await (prisma.company as any).update({
      where: { id },
      data: { status: 'rejected' }
    });
    const phone = (company.owner_phone || '').replace(/[^0-9]/g, '');
    const msg = encodeURIComponent(`Hello ${company.owner_name || 'there'}, your enrollment application for "${company.name}" on Qelto Lyne has been declined. Reason: ${reason}. Please contact support if you believe this is an error.`);
    const waLink = phone ? `https://wa.me/${phone}?text=${msg}` : null;
    res.json({ success: true, whatsapp: waLink });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed' });
  }
});

// Reject branch with reason (generates WhatsApp link)
app.post('/api/admin/branches/:id/reject', masterAuth, async (req, res) => {
  try {
    const id = String(req.params.id);
    const reason = String(req.body.reason || 'This location did not meet our platform requirements.');
    const branch = await (prisma.branch as any).update({
      where: { id },
      data: { status: 'rejected' }
    });
    const phone = (branch.manager_phone || '').replace(/[^0-9]/g, '');
    const msg = encodeURIComponent(`Hello ${branch.manager_name || 'there'}, your branch "${branch.name}" on Qelto Lyne has been declined. Reason: ${reason}. Please contact support for more information.`);
    const waLink = phone ? `https://wa.me/${phone}?text=${msg}` : null;
    res.json({ success: true, whatsapp: waLink });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.post('/api/admin/users/reset-password', masterAuth, async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
        
        const hashedPassword = await bcrypt.hash(password, 10);
        await prisma.profile.update({
            where: { email: email.toLowerCase().trim() },
            data: { password: hashedPassword }
        });
        
        console.log(`[MASTER ADMIN] Password reset success for ${email}`);
        res.json({ success: true });
    } catch (err: any) {
        console.error('[MASTER RESET] Error:', err.message);
        res.status(500).json({ error: 'Failed to reset password' });
    }
});

// ── Phase 14: Analytical Hub & Intelligence ───────────────────

app.get('/api/admin/intelligence', masterAuth, async (req, res) => {
    try {
        const bookings = await prisma.booking.findMany({
            select: { created_at: true, branch_id: true }
        });

        // Heatmap: [DayOfWeek][Hour] count
        const heatmap: any = {};
        bookings.forEach(b => {
            const d = new Date(b.created_at);
            const day = d.getDay();
            const hour = d.getHours();
            if (!heatmap[day]) heatmap[day] = {};
            heatmap[day][hour] = (heatmap[day][hour] || 0) + 1;
        });

        // Revenue & Growth Stats
        const companies = await prisma.company.findMany({ select: { id: true, name: true } });
        const companyUsage = await Promise.all(companies.map(async c => {
            const count = await prisma.booking.count({ 
                where: { branch: { company_id: c.id } } 
            });
            
            // Check for inactivity (no bookings in last 7 days)
            const recentCount = await prisma.booking.count({
                where: { 
                    branch: { company_id: c.id },
                    created_at: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
                }
            });

            return { 
                id: c.id, 
                name: c.name, 
                bookings: count, 
                revenue: count * 15,
                isAtRisk: count > 0 && recentCount === 0 
            };
        }));

        res.json({ data: { heatmap, companyUsage: companyUsage.sort((a,b) => b.bookings - a.bookings) } });
    } catch (err) {
        res.status(500).json({ error: 'Failed to generate intelligence' });
    }
});

// ── Support Ticketing ──────────────────────────────────────────

app.get('/api/admin/tickets', masterAuth, async (req, res) => {
    try {
        const tickets = await prisma.supportTicket.findMany({
            include: { company: { select: { name: true, owner_name: true, owner_phone: true } } },
            orderBy: { created_at: 'desc' }
        });
        res.json({ data: tickets });
    } catch (err) { res.status(500).json({ error: 'Failed to fetch tickets' }); }
});

app.patch('/api/admin/tickets/:id', masterAuth, async (req, res) => {
    try {
        const ticket = await prisma.supportTicket.update({
            where: { id: String(req.params.id) },
            data: { status: req.body.status }
        });
        res.json({ data: ticket });
    } catch (err) { res.status(500).json({ error: 'Update failed' }); }
});

app.post('/api/tickets', authenticateToken, async (req: any, res) => {
    try {
        const { subject, message } = req.body;
        if (!subject || !message) return res.status(400).json({ error: 'Missing fields' });
        
        // Use company_id from token
        const ticket = await prisma.supportTicket.create({
            data: { 
              company_id: req.user.company_id, 
              subject: String(subject), 
              message: String(message) 
            }
        });
        res.json({ data: ticket });
    } catch (err) { res.status(500).json({ error: 'Ticket creation failed' }); }
});

// ── Broadcast Tool ─────────────────────────────────────────────

app.post('/api/admin/broadcast', masterAuth, async (req, res) => {
    try {
        const { message } = req.body;
        if (!message) return res.status(400).json({ error: 'Message required' });

        const companies = await prisma.company.findMany({
            where: { status: 'approved' },
            select: { owner_name: true, owner_phone: true, name: true }
        });

        const links = companies.filter(c => c.owner_phone).map(c => {
            const phone = c.owner_phone!.replace(/[^0-9]/g, '');
            const personalized = message.replace(/{owner}/g, c.owner_name || 'Partner').replace(/{company}/g, c.name);
            return {
                name: c.name,
                owner: c.owner_name,
                url: `https://wa.me/${phone}?text=${encodeURIComponent(personalized)}`
            };
        });

        res.json({ data: links });
    } catch (err) { res.status(500).json({ error: 'Broadcast generation failed' }); }
});

app.get('/api/system-config', async (req, res) => {
    try {
        const config = await (prisma as any).systemConfig.findFirst({ where: { id: 1 } });
        res.json({ data: config });
    } catch (err) { res.status(500).json({ error: 'Config error' }); }
});

app.patch('/api/admin/system-config', masterAuth, async (req, res) => {
    try {
        const config = await (prisma as any).systemConfig.update({
            where: { id: 1 },
            data: req.body
        });
        res.json({ data: config });
    } catch (err) { res.status(500).json({ error: 'Failed to update config' }); }
});

// ── Maintenance Shield ─────────────────────────────────────────
app.use(async (req, res, next) => {
    // Exempt Admin, Master, and System Config routes
    if (req.path.startsWith('/api/admin') || req.path.startsWith('/api/master') || req.path.includes('/api/system-config')) return next();
    
    try {
        const config = await (prisma as any).systemConfig.findUnique({ where: { id: 1 } });
        if (config?.maintenance_mode) {
            return res.status(503).json({ error: 'System is currently under maintenance. Please try again later.' });
        }
    } catch (_e) {
        // DB temporarily unreachable — fail open, do not block traffic
    }
    next();
});

app.delete('/api/admin/companies/:id', masterAuth, async (req, res) => {
    try {
        const id = String(req.params.id);
        // Cascade delete: Bookings -> Stylists -> Branches -> SupportTickets -> Company
        // Note: Prisma schema might already handle cascades, but we'll be safe for this POC
        await prisma.booking.deleteMany({ where: { branch: { company_id: id } } });
        await prisma.branch.deleteMany({ where: { company_id: id } });
        await (prisma as any).supportTicket?.deleteMany({ where: { company_id: id } });
        await prisma.company.delete({ where: { id } });
        res.json({ success: true });
    } catch (err: any) {
        console.error('[ADMIN DELETE COMPANY] Failed:', err.message);
        res.status(500).json({ error: 'Failed to delete company' });
    }
});

app.delete('/api/admin/branches/:id', masterAuth, async (req, res) => {
    try {
        const id = String(req.params.id);
        // Cascading delete for a single branch
        await prisma.booking.deleteMany({ where: { branch_id: id } });
        await prisma.branch.delete({ where: { id } });
        res.json({ success: true });
    } catch (err: any) {
        console.error('[ADMIN DELETE BRANCH] Failed:', err.message);
        res.status(500).json({ error: 'Failed to delete branch' });
    }
});

app.post('/api/admin/companies/:id/approve', masterAuth, async (req, res) => {
    try {
        const id = String(req.params.id);
        console.log(`[ADMIN] Approving company: ${id}`);
        const company = await (prisma.company as any).update({
            where: { id },
            data: { status: 'approved' }
        });
        // Build WhatsApp notification link for the master to send
        const phone = (company.owner_phone || '').replace(/[^0-9]/g, '');
        const msg = encodeURIComponent(`Hello ${company.owner_name || 'there'}, your business "${company.name}" has been approved on Qelto Lyne! You can now login and manage your branches. Welcome aboard!`);
        const waLink = phone ? `https://wa.me/${phone}?text=${msg}` : null;
        res.json({ success: true, whatsapp: waLink });
    } catch (err: any) {
        console.error(`[ADMIN ERROR] Company approve failed for ${req.params.id}:`, err.message);
        res.status(500).json({ error: 'Failed' });
    }
});



app.post('/api/admin/branches/:id/approve', masterAuth, async (req, res) => {
    try {
        const id = String(req.params.id);
        console.log(`[ADMIN] Approving branch: ${id}`);
        const branch = await (prisma.branch as any).update({
            where: { id },
            data: { status: 'approved' }
        });
        // Build WhatsApp notification link for the master to send
        const phone = (branch.manager_phone || '').replace(/[^0-9]/g, '');
        const msg = encodeURIComponent(`Hello ${branch.manager_name || 'there'}, your branch "${branch.name}" on Qelto Lyne has been activated! Customers can now book at /book/${branch.slug}. Congratulations!`);
        const waLink = phone ? `https://wa.me/${phone}?text=${msg}` : null;
        res.json({ success: true, whatsapp: waLink });
    } catch (err: any) {
        console.error(`[ADMIN ERROR] Branch approve failed for ${req.params.id}:`, err.message);
        res.status(500).json({ error: 'Failed' });
    }
});



// ── Branch Endpoints ─────────────────────────────────────────────
app.get('/api/branches', async (req: any, res) => {
  try {
    const { slug } = req.query;
    const authHeader = req.headers['authorization'];
    
    if (slug) {
      const branch = await prisma.branch.findUnique({ 
        where: { slug: String(slug) },
        include: { company: { select: { name: true } } }
      });
      return res.json({ data: branch ? [branch] : [] });
    }

    let company_id = req.query.company_id ? String(req.query.company_id) : undefined;
    
    if (authHeader) {
      try {
        const user = (jwt as any).verify(authHeader.split(' ')[1], JWT_SECRET);
        if (user.role === 'owner') company_id = user.company_id;
      } catch (e) { /* fall back to public */ }
    }

    const branches = await prisma.branch.findMany({
      where: company_id ? { company_id } : { status: 'approved', company: { status: 'approved' } },
      orderBy: { name: 'asc' },
      include: { company: { select: { name: true } } }
    });
    res.json({ data: branches });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.post('/api/branches', authenticateToken, async (req: any, res) => {
  try {
    const validated = BranchSchema.parse(req.body);
    
    // Authorization: Must match the authenticated user's company
    if (req.user.role !== 'master' && req.user.company_id !== validated.company_id) {
       return res.status(403).json({ error: 'You can only create branches for your own company' });
    }

    const company = await (prisma.company as any).findUnique({ where: { id: validated.company_id } });
    if (!company) return res.status(404).json({ error: 'Associated company not found' });
    if (company.status !== 'approved') return res.status(403).json({ error: 'Your company enrollment is still pending or was not approved. You cannot create branches yet.' });

    const existing = await prisma.branch.findUnique({ where: { slug: validated.slug } });
    if (existing) return res.status(400).json({ error: 'URL Slug is already in use' });

    // First branch is auto-approved; subsequent branches require master approval
    const existingBranchCount = await prisma.branch.count({ where: { company_id: validated.company_id } });
    const branchStatus = existingBranchCount === 0 ? 'approved' : 'pending';

    const branch = await (prisma.branch as any).create({ 
      data: { 
        ...validated,
        status: branchStatus
      } 
    });
    
    broadcastBranchUpdate(branch.id);
    res.json({ data: [branch], status: branchStatus }); 
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0].message });
    console.error('Branch Creation ERROR:', err);
    res.status(500).json({ error: 'Failed' });
  }
});

app.patch('/api/branches/:id', authenticateToken, async (req: any, res) => {
  try {
    const id = req.params.id;
    const existingBranch = await prisma.branch.findUnique({ where: { id } });
    if (!existingBranch) return res.status(404).json({ error: 'Branch not found' });

    // Ownership check
    if (req.user.role !== 'master' && req.user.company_id !== existingBranch.company_id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const branch = await prisma.branch.update({
      where: { id },
      data: req.body // In production, wrap this in a PartialBranchSchema
    });
    broadcastBranchUpdate(branch.id);
    res.json({ data: [branch] });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

// ── Bookings Endpoints ───────────────────────────────────────────
app.get('/api/bookings/track/:ref', async (req, res) => {
  try {
    const booking = await prisma.booking.findFirst({
      where: { booking_ref: String(req.params.ref).toUpperCase() },
      include: { 
        branch: {
          include: { company: true }
        }
      }
    });
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    res.json({ data: booking });
  } catch (err) {
    console.error('Track Booking ERROR:', err);
    res.status(500).json({ error: 'Failed to fetch tracking info' });
  }
});

app.get('/api/bookings', async (req: any, res) => {
  try {
    const branch_id = req.query.branch_id ? String(req.query.branch_id) : undefined;
    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate = req.query.endDate ? new Date(String(req.query.endDate)) : undefined;

    const where: any = {};
    if (branch_id) where.branch_id = branch_id;
    
    if (startDate || endDate) {
      where.OR = [
        {
          created_at: {
            gte: startDate,
            lte: endDate
          }
        },
        {
          scheduled_at: {
            gte: startDate,
            lte: endDate
          }
        }
      ];
    }

    if (!branch_id) return res.status(401).json({ error: 'Authentication required' });

    const bookings = await prisma.booking.findMany({
      where,
      orderBy: { created_at: 'asc' },
    });
    res.json({ data: bookings });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.post('/api/bookings', async (req, res) => {
  try {
    const validated = BookingSchema.parse(req.body);
    
    // Check if branch exists and is open
    const branch = await prisma.branch.findUnique({ where: { id: validated.branch_id } });
    if (!branch) return res.status(404).json({ error: 'Branch not found' });
    if (!branch.is_open && validated.type === 'walk_in') {
      return res.status(400).json({ error: 'This branch is currently closed for walk-ins' });
    }

    const branchUpdate = await prisma.branch.update({
      where: { id: validated.branch_id },
      data: { last_token: { increment: 1 } }
    });
    const nextToken = branchUpdate.last_token;

    const booking_ref = (Math.random().toString(36).substring(2, 6) + Math.random().toString(36).substring(2, 6)).toUpperCase();

    const booking = await prisma.booking.create({
      data: {
        branch_id: validated.branch_id,
        customer_name: validated.customer_name,
        customer_phone: validated.customer_phone,
        type: validated.type,
        status: 'waiting',
        scheduled_at: validated.scheduled_at ? new Date(validated.scheduled_at) : null,
        token_number: nextToken,
        booking_ref,
      },
    });

    broadcastBranchUpdate(booking.branch_id);
    res.json({ data: [booking] });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues[0].message });
    console.error('Booking Creation ERROR:', err);
    res.status(500).json({ error: 'Failed to create booking' });
  }
});

app.patch('/api/bookings/:id', async (req, res) => {
  try {
    const booking = await prisma.booking.update({
      where: { id: req.params.id },
      data: req.body
    });
    broadcastBranchUpdate(booking.branch_id);
    res.json({ data: [booking] });
  } catch (err) {
    console.error('Booking Update ERROR:', err);
    res.status(500).json({ error: 'Failed to update booking' });
  }
});

app.delete('/api/bookings/:id', async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (booking) {
      await prisma.booking.delete({ where: { id: req.params.id } });
      broadcastBranchUpdate(booking.branch_id);
    }
    res.json({ data: null });
  } catch (err) {
    console.error('Booking Delete ERROR:', err);
    res.status(500).json({ error: 'Failed to delete booking' });
  }
});

// Catch-all route for SPA - must be AFTER all other /api routes
app.get('*path', (req, res) => {
  try {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'API route not found' });
    }
    const spaIndex = path.join(process.cwd(), '..', 'dist', 'index.html');
    res.sendFile(spaIndex);
  } catch (err) {
    console.error(`[SPA ERROR]`, err);
    res.status(500).send("SPA Error");
  }
});

// ── Global Error Handler (safety net — prevents internal errors leaking to users) ──
app.use((err: any, req: any, res: any, _next: any) => {
  const isProd = process.env.NODE_ENV === 'production';
  console.error('[SERVER ERROR]', err);
  res.status(err.status || 500).json({
    error: isProd
      ? 'Something went wrong. Please try again.'
      : (err.message || 'Internal server error')
  });
});

// ── Auto-Cleanup Task ───────────────────────────────────────────
const startAutoCleanup = () => {
  const PURGE_INTERVAL = 24 * 60 * 60 * 1000; // Daily check
  const DAYS_TO_KEEP = 4;

  const purgeOldData = async () => {
    try {
      const cutOffDate = new Date();
      cutOffDate.setDate(cutOffDate.getDate() - DAYS_TO_KEEP);

      const result = await prisma.booking.deleteMany({
        where: { created_at: { lt: cutOffDate } }
      });
      if (result.count > 0) {
        console.log(`[Auto-Cleanup] Purged ${result.count} stale bookings.`);
      }
    } catch (err) {
      console.error('[Auto-Cleanup] Error during purge:', err);
    }
  };

  purgeOldData();
  setInterval(purgeOldData, PURGE_INTERVAL);
};

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`[INIT] Backend online on port ${PORT}`);

  // Non-blocking DB warm-up with retry (handles Supabase free-tier cold-start)
  const warmupDB = async (attempt = 1): Promise<void> => {
    try {
      const exists = await (prisma as any).systemConfig.findUnique({ where: { id: 1 } });
      if (!exists) {
        await (prisma as any).systemConfig.create({ data: { id: 1, maintenance_mode: false } });
        console.log('[INIT] SystemConfig initialized.');
      } else {
        console.log('[INIT] DB connection established. System ready.');
      }
      startAutoCleanup();
    } catch (e: any) {
      const delay = Math.min(attempt * 3000, 15000);
      console.warn(`[INIT] DB not ready (attempt ${attempt}/5). Retrying in ${delay / 1000}s...`);
      if (attempt < 5) {
        setTimeout(() => warmupDB(attempt + 1), delay);
      } else {
        console.error('[INIT] DB warmup failed after 5 attempts. Server is running but DB may be unavailable.');
        startAutoCleanup();
      }
    }
  };

  warmupDB();
});
