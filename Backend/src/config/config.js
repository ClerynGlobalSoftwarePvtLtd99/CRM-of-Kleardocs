import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { detectSmtpPreset } from "../services/mailer.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from root Backend directory, override any already-set vars
dotenv.config({ 
  path: path.resolve(__dirname, "../../.env"),
  override: true 
});

// Startup check — confirms which mail provider is configured
// Any free SMTP account (Gmail/Outlook/Yahoo/Zoho) is used first, Brevo is the fallback.
const smtpReady = Boolean(process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.MAIL_PASSWORD));
const brevoReady = Boolean((process.env.BREVO_API_KEY || "").trim());
const mailPreset = process.env.SMTP_USER ? detectSmtpPreset(process.env.SMTP_USER) : null;

console.log("[CONFIG] Env loaded ✓");
console.log("[CONFIG] MAIL_PROVIDER (auto):", smtpReady ? `smtp (free${mailPreset ? " - " + mailPreset.label : ""})` : brevoReady ? "brevo" : "✗ NOT SET");
console.log("[CONFIG] SMTP_USER:", process.env.SMTP_USER || "not set");
console.log("[CONFIG] SMTP_HOST:", process.env.SMTP_USER ? (process.env.SMTP_HOST || (mailPreset ? `${mailPreset.host}:${mailPreset.port} (detected)` : "not detected — set SMTP_HOST")) : "-");
console.log("[CONFIG] SMTP_PASS set:", smtpReady ? "yes" : "no");
console.log("[CONFIG] BREVO_API_KEY:", process.env.BREVO_API_KEY ? `${process.env.BREVO_API_KEY.substring(0, 16)}...` : "not set");
console.log("[CONFIG] BREVO_SENDER_EMAIL:", process.env.BREVO_SENDER_EMAIL || "not set");

// export const config = {
//     port: process.env.PORT || 5000,
//     mongoURI: process.env.MONGO_URI,
//     jwtSecret: process.env.JWT_SECRET,
//     jwtExpiration: process.env.JWT_EXPIRATION,
//     email: {
//         host: process.env.EMAIL_HOST,
//         port: process.env.EMAIL_PORT,
//         user: process.env.EMAIL_USER,
//         pass: process.env.EMAIL_PASS,
//     },
// };