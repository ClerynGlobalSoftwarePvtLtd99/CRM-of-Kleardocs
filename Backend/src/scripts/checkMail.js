/**
 * Mail setup checker - works for free SMTP (Gmail/Outlook/Yahoo/Zoho) and for Brevo.
 *
 *   npm run mail:check                 -> verify the .env settings and log in
 *   npm run mail:test                  -> also send a real test mail to the sender address
 *   npm run mail:test -- you@mail.com  -> send the test mail to another address
 *
 * No database connection is needed, so this runs even when MONGO_URI is unset.
 */
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { checkBrevoAccountStatus } from "../services/brevoEmail.service.js";
import {
  resolveMailProvider,
  validateMailConfig,
  verifySmtpConnection,
  getFromHeader,
  getSmtpConfig,
  detectSmtpPreset,
  sendMail
} from "../services/mailer.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "../../.env") });

const ok = (label, value) => console.log(`  \x1b[32m\u2713\x1b[0m ${label}: ${value}`);
const bad = (label, value) => console.log(`  \x1b[31m\u2717\x1b[0m ${label}: ${value}`);
const info = (label, value) => console.log(`  \u00b7 ${label}: ${value}`);

async function main() {
  const argList = process.argv.slice(2);
  const sendFlagIndex = argList.findIndex((a) => a === "--send" || a === "-s");
  const targetArg = sendFlagIndex !== -1 ? argList[sendFlagIndex + 1] : argList.find((a) => a.includes("@"));

  console.log("\n=== Kleardocs mail setup ===\n");
  console.log("[1] Environment file");
  const envPath = path.join(__dirname, "../../.env");
  const provider = resolveMailProvider();
  if (provider) ok("active provider", provider);
  else bad("active provider", "NONE - SMTP_USER/SMTP_PASS and BREVO_API_KEY are all missing");

  console.log("\n[2] Configuration");
  const cfg = validateMailConfig();
  cfg.errors.forEach((e) => bad("error", e));
  cfg.warnings.forEach((w) => info("warning", w));
  if (cfg.errors.length === 0) ok("configuration", "valid");

  if (!provider) {
    console.log("\nNo mail account found. Fill SMTP_USER + SMTP_PASS or BREVO_API_KEY in Backend/.env");
    console.log(`(template: Backend/env.example, path: ${envPath})\n`);
    process.exitCode = 1;
    return;
  }

  if (provider === "brevo") {
    console.log("\n[3] Brevo account login (API)");
    const key = String(process.env.BREVO_API_KEY || "");
    info("API key", `${key.slice(0, 12)}... (${key.length} chars)`);
    if (!key.startsWith("xkeysib-")) bad("key format", "BREVO_API_KEY must start with xkeysib-");

    const brevo = await checkBrevoAccountStatus();
    if (!brevo.connected) {
      bad("login failed", brevo.error);
      console.log("\n  How to fix this:");
      if (/ip/i.test(String(brevo.error || ""))) {
        console.log("  - Brevo Authorized-IP restriction is ON. Turn it off at app.brevo.com/security/authorised_ip,");
        console.log("    or add this server's outbound IP - but it changes on every Render restart/redeploy.");
      } else {
        console.log("  - Copy the key again from Brevo > Settings > SMTP & API > API keys.");
        console.log("  - A deleted or deactivated key gives the same error.");
      }
      process.exitCode = 1;
      return;
    }

    const acc = brevo.account || {};
    ok("login", acc.companyName || acc.email || "connected");
    const requests = (acc.stats && acc.stats.requests) || {};
    const left = requests.remainingDailyTransactional ?? requests.remainingDailyMarketing;
    if (left !== undefined) info("mails left today", left);

    const sender =
      process.env.BREVO_SENDER_EMAIL || process.env.MAIL_SENDER_EMAIL || process.env.SMTP_FROM;
    if (!sender) bad("sender", "BREVO_SENDER_EMAIL is empty - Brevo refuses mail with no sender.");
    else ok("sender", sender);
    info("reminder", "that sender address or domain must be verified inside Brevo before it can send");
  } else {
    console.log("\n[3] Mail account login (SMTP auth)");
    const smtp = getSmtpConfig();
    const preset = detectSmtpPreset(smtp.user);
    if (preset) ok("detected provider", `${preset.label} -> ${smtp.host}:${smtp.port}${smtp.secure ? " (SSL)" : " (STARTTLS)"}`);
    else info("provider", `not a known free service, using SMTP_HOST ${smtp.host}:${smtp.port}`);

    const verify = await verifySmtpConnection();
    if (verify.connected) {
      ok("connection", `${verify.host}:${verify.port}`);
      ok("account", verify.account);
    } else {
      bad("connection failed", verify.error);
      console.log("\n  How to fix this:");
      if (preset) {
        console.log(`  - ${preset.label}: ${preset.hint}.`);
        console.log(`  - Send SMTP_PASS as one run-on string with no spaces (host ${preset.host}, port ${preset.port}${preset.secure ? ", SSL" : ", STARTTLS"}).`);
      } else {
        console.log(`  - ${smtp.user} has no built-in preset, so SMTP_HOST/SMTP_PORT/SMTP_SECURE must be correct`);
        console.log("    for that mailbox provider - check their SMTP settings page.");
      }
      console.log("  - A normal login password is rejected by Gmail, Outlook and Yahoo - use an App Password.");
      process.exitCode = 1;
      return;
    }

    const from = getFromHeader();
    ok("mails will appear as", `${from.name} <${from.address}>`);
  }

  if (sendFlagIndex === -1 && !targetArg) {
    console.log("\nAuth is good. Run  npm run mail:test  to send a real test mail.\n");
    return;
  }

  console.log("\n[4] Test send");
  const to =
    targetArg && targetArg.includes("@")
      ? targetArg
      : process.env.SMTP_USER || process.env.BREVO_SENDER_EMAIL || process.env.MAIL_SENDER_EMAIL;
  if (!to || !to.includes("@")) {
    console.log("\nNo target address known. Run:  npm run mail:test -- someone@example.com\n");
    process.exitCode = 1;
    return;
  }
  console.log(`  sending to ${to} ...`);
  const result = await sendMail({
    toArray: [to],
    subject: "Kleardocs CRM - mail delivery test",
    htmlContent:
      "<p>This mail was sent by your Kleardocs CRM backend using the account configured in Backend/.env.</p>" +
      "<p>If you can read this, invoice and reminder mails will deliver correctly.</p>",
    tags: [`${provider}-test`]
  });
  ok("sent", result.messageId || "(no message id)");
  console.log(`  provider: ${result.provider}`);
  console.log("\nEverything works - now copy these same values into Render > Environment.\n");
}

main().catch((err) => {
  console.error("\n\x1b[31mMail check failed:\x1b[0m", err.message || err);
  process.exit(1);
});
