import {existsSync, readFileSync} from 'node:fs';
import {createServer} from 'node:https';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {startAcademicVerificationWorker} from './services/academic-verification-queue.js';
import consultationRoutes,{expireConsultations} from './routes/consultation.routes.js';
import mobileServiceRoutes,{expireMobileRequests} from './routes/mobile-service.routes.js';
import intelligenceRoutes from './routes/intelligence.routes.js';
import {prisma} from './prisma.js';
import {turnIsConfigured} from './services/consultation-turn.js';
import {expireWorkshopRequests} from './services/workshop-engagement.js';
import workshopRoutes from './routes/workshop.routes.js';
import {requestContext,unexpectedErrorHandler} from './middleware/request-observability.js';
import customerRoutes from './routes/customer.routes.js';
import serviceRequestRoutes from './routes/mechanic-service-requests.routes.js';
import mechanicWorkflowRoutes from './routes/mechanic-workflow.routes.js';
import mechanicRegistrationRoutes from './routes/mechanic-registration.routes.js';
import mechanicsRoutes from './routes/mechanics.routes.js';
import passwordResetRoutes from "./routes/password-reset.routes.js";
import adminInvitationRoutes from "./routes/admin-invitations.routes.js";
import authRoutes from "./routes/auth.routes.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import adminRoutes from "./routes/admin.routes.js";
import adminOtpRoutes from "./routes/admin-otp.routes.js";
dotenv.config();

const app = express();
const port = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
const host = process.env.MOTEXA_BIND_HOST?.trim() || (process.env.NODE_ENV === 'production' ? '::' : '127.0.0.1');
const allowedOrigins = process.env.MOTEXA_CORS_ORIGINS?.split(',').map(value=>value.trim()).filter(Boolean);

app.use(requestContext());
app.use(cors(allowedOrigins?.length ? {origin:allowedOrigins} : undefined));
app.use(express.json({limit:'8mb'}));

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "MOTEXA Backend is running successfully!",
  });
});
app.get('/api/ready',async (_req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try {
    await prisma.$queryRaw`SELECT 1`;
    if (process.env.MOTEXA_REQUIRE_TURN==='true'&&!turnIsConfigured()) {
      return res.status(503).json({success:false,database:'ready',message:'Required call relay configuration is missing.'});
    }
    return res.json({success:true,database:'ready'});
  } catch {
    res.status(503).json({success:false,message:'Database unavailable.'});
  }
});
app.use("/api/auth", authRoutes);
app.use("/api/workshop",workshopRoutes);
app.use("/api/mobile-service",mobileServiceRoutes);
app.use("/api/customer",customerRoutes);
app.use("/api/consultations",consultationRoutes);
app.use("/api/intelligence",intelligenceRoutes);
app.use("/api/auth/mechanic",mechanicRegistrationRoutes);
app.use("/api/mechanics",mechanicsRoutes);
app.use("/api/service-requests",serviceRequestRoutes);
app.use("/api/mechanic-workflow",mechanicWorkflowRoutes);
app.use("/api/auth/password-reset", passwordResetRoutes);
app.use("/api/admin-management", adminRoutes);
app.use("/api/admin-invitations", adminInvitationRoutes);
app.use("/api/auth/admin", adminOtpRoutes);
if (process.argv.includes('--web') || process.env.MOTEXA_WEB_DIST) {
  const dist = process.env.MOTEXA_WEB_DIST
    ? resolve(process.env.MOTEXA_WEB_DIST)
    : fileURLToPath(new URL('../../mobile/dist/', import.meta.url));
  if (!existsSync(resolve(dist, 'index.html'))) throw new Error('Build the Expo web app with npm run build:web first.');
  const serveWeb = express.static(dist, {extensions: ['html'], redirect: true});
  app.get('/customer', (req, res, next) => {
    if (req.path.endsWith('/')) return next();
    const query = req.originalUrl.slice(req.path.length);
    res.redirect(307, '/customer/' + query);
  });
  const mechanicDetailPage=resolve(dist,'admin/mechanics/[id].html');
  app.get(/^\/admin\/mechanics\/[A-Za-z0-9_-]+\/?$/, (_req,res,next)=>{
    if(!existsSync(mechanicDetailPage))return next();
    res.sendFile(mechanicDetailPage);
  });
  app.use((req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    serveWeb(req, res, next);
  });
}
app.use(unexpectedErrorHandler());
setInterval(() => {
  void expireMobileRequests().catch(() => console.error('Could not expire mobile service requests.'));
}, 15000).unref();
setInterval(() => {
  void expireConsultations().catch(() => console.error('Could not expire consultation records.'));
},15000).unref();
setInterval(() => {
  void expireWorkshopRequests().catch(() => console.error('Could not expire workshop requests.'));
}, 30000).unref();
const tlsCert = process.env.MOTEXA_TLS_CERT_FILE;
const tlsKey = process.env.MOTEXA_TLS_KEY_FILE;
if (Boolean(tlsCert) !== Boolean(tlsKey)) throw new Error('Configure both MOTEXA_TLS_CERT_FILE and MOTEXA_TLS_KEY_FILE.');
const httpsServer = tlsCert && tlsKey ? createServer({cert: readFileSync(tlsCert), key: readFileSync(tlsKey)}, app) : undefined;
const server = (httpsServer ?? app).listen(port, host, () => {
  startAcademicVerificationWorker();
  const address = server.address();
  if (address && typeof address !== 'string') {
    const ip = address.address.includes(':') ? '[' + address.address + ']' : address.address;
    console.log(`MOTEXA Server listening on ${httpsServer ? 'https' : 'http'}://` + ip + ':' + address.port);
  }
});
server.on('error', (error: NodeJS.ErrnoException) => {
  console.error('MOTEXA could not bind ' + host + ':' + port + ' (' + (error.code ?? 'listen failed') + ').');
  process.exitCode = 1;
  void prisma.$disconnect();
});
