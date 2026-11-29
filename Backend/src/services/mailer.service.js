import nodemailer from "nodemailer";
import { sendEmailViaBrevo } from "./brevoEmail.service.js";
import { ApiError } from "../utils/response.js";

/**
 * Unified Mail Service
 * Sends emails through any FREE mail account - Gmail, Outlook/Hotmail, Yahoo,
 * Zoho, iCloud or a business mailbox - using Nodemailer, and falls back to Brevo
 * only when SMTP is not configured.
 *
 * Setup (env vars) - a known free provider needs only two values:
 *   SMTP_USER = someone@gmail.com          (any mail id)
 *   SMTP_PASS = that account's App Password / SMTP password
 *   SMTP_HOST, SMTP_PORT and SMTP_SECURE are detected from the address domain
 *   and can always be overridden by hand.
 *   MAIL_PROVIDER = smtp | brevo | auto    (optional, "auto" is the default)
 */

const DEFAULT_SMTP_HOST = "smtp.gmail.com";
const DEFAULT_SMTP_PORT = 587;
const DEFAULT_SENDER_NAME = "Kleardocs Solutions Private Limited";

/**
 * Free mail providers matched against the SMTP_USER domain, so switching to
 * another mail id needs no code change - only new SMTP_USER/SMTP_PASS.
 * consumer=true means the provider forces From to be the login account.
 */
const SMTP_PRESETS = [
  { test: /@(gmail|googlemail)\.com$/i, host: "smtp.gmail.com", port: 587, secure: false, consumer: true, label: "Gmail", hint: "use a 16-char App Password from myaccount.google.com/apppasswords" },
  { test: /@(outlook|hotmail|live|msn)\.(com|in|co\.in|com\.au)$/i, host: "smtp-mail.outlook.com", port: 587, secure: false, consumer: true, label: "Outlook/Hotmail", hint: "allow SMTP in the account security settings" },
  { test: /@office365\.com$/i, host: "smtp.office365.com", port: 587, secure: false, consumer: true, label: "Microsoft 365", hint: "SMTP AUTH can be switched off by the tenant admin" },
  { test: /@yahoo\.(com|co\.in|in|com\.sg)$/i, host: "smtp.mail.yahoo.com", port: 465, secure: true, consumer: true, label: "Yahoo", hint: "generate an App Password for Mail in Yahoo account security" },
  { test: /@icloud\.com$/i, host: "smtp.mail.me.com", port: 587, secure: false, consumer: true, label: "iCloud", hint: "needs an Apple-specific password" },
  { test: /@zoho\.(com|in)$/i, host: "smtp.zoho.in", port: 465, secure: true, consumer: false, label: "Zoho Mail", hint: "the free Zoho plan blocks SMTP - Mail Lite or higher is required" }
];

let cachedTransport = null;
let cachedSignature = "";

const clean = (value) => (value === undefined || value === null ? "" : String(value).trim());

/**
 * Find the free-mail provider preset for an address
 * @param {string} email
 * @returns {Object|null}
 */
export const detectSmtpPreset = (email) => {
  const address = clean(email).toLowerCase();
  return SMTP_PRESETS.find((preset) => preset.test.test(address)) || null;
};

/**
 * Read free-SMTP configuration from environment, detecting the mail provider
 * from the SMTP_USER domain unless SMTP_HOST is given explicitly.
 * @returns {Object|null} - SMTP config or null when not configured
 */
export const getSmtpConfig = () => {
  const user = clean(process.env.SMTP_USER || process.env.MAIL_SENDER_EMAIL);
  const pass = clean(process.env.SMTP_PASS || process.env.MAIL_PASSWORD);

  if (!user || !pass) return null;

  const preset = detectSmtpPreset(user);
  const host = clean(process.env.SMTP_HOST) || (preset ? preset.host : DEFAULT_SMTP_HOST);
  const port = Number(clean(process.env.SMTP_PORT)) || (preset ? preset.port : DEFAULT_SMTP_PORT);
  const secure = process.env.SMTP_SECURE
    ? clean(process.env.SMTP_SECURE).toLowerCase() === "true"
    : preset
      ? preset.secure
      : port === 465;

  return { host, port, secure, user, pass, label: preset ? preset.label : null, preset };
};

/**
 * Get (and cache) the nodemailer transport for the configured free mail account
 * @returns {Object|null} - nodemailer transporter or null when SMTP is not configured
 */
export const getTransport = () => {
  const config = getSmtpConfig();
  if (!config) return null;

  const signature = `${config.host}:${config.port}:${config.secure}:${config.user}`;
  if (!cachedTransport || cachedSignature !== signature) {
    cachedTransport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
      tls: { servername: config.host },
      pool: true,
      maxConnections: 2,
      timeout: 30000
    });
    cachedSignature = signature;
  }

  return cachedTransport;
};

export const isSmtpConfigured = () => !!getSmtpConfig();
export const isBrevoConfigured = () => !!clean(process.env.BREVO_API_KEY);

/**
 * Resolve which provider should be used for this send
 * @returns {string|null} - "smtp" | "brevo" | null
 */
export const resolveMailProvider = () => {
  const forced = clean(process.env.MAIL_PROVIDER).toLowerCase();

  if (forced === "brevo") return isBrevoConfigured() ? "brevo" : null;
  if (forced === "smtp") return isSmtpConfigured() ? "smtp" : null;

  // auto (default): prefer the free SMTP account, then Brevo
  if (isSmtpConfigured()) return "smtp";
  if (isBrevoConfigured()) return "brevo";
  return null;
};

const normalizeList = (value) => {
  if (!value) return [];
  const list = Array.isArray(value) ? value : String(value).split(",");
  return list.map((item) => clean(typeof item === "object" && item ? item.email : item)).filter(Boolean);
};

/**
 * Extract the bare email address from a value that may look like '"Name" <a@b.com>'
 * @param {string} value
 * @returns {string|null}
 */
const parseAddress = (value) => {
  const match = clean(value).match(/[\w.+\-]+@[\w.+\-]+\.\w{2,}/);
  return match ? match[0] : null;
};

const parseDisplayName = (value) => {
  const match = clean(value).match(/^\s*"?([^"<>]+?)"?\s*</);
  return match ? match[1].trim() : null;
};

const buildFromHeader = (smtpUser, senderName, senderEmail) => {
  const config = getSmtpConfig();
  const smtpFrom = process.env.SMTP_FROM;
  const name =
    clean(senderName) ||
    clean(process.env.MAIL_SENDER_NAME) ||
    clean(process.env.BREVO_SENDER_NAME) ||
    parseDisplayName(smtpFrom) ||
    DEFAULT_SENDER_NAME;

  let address =
    parseAddress(smtpFrom) ||
    parseAddress(process.env.MAIL_SENDER_EMAIL) ||
    parseAddress(senderEmail) ||
    parseAddress(smtpUser) ||
    smtpUser;

  // Consumer free-mail providers (Gmail, Outlook, Yahoo, iCloud) reject or silently
  // rewrite a From address that is not the login account, so fall back to the login
  // address to avoid invisible failures.
  const lockedToLogin = Boolean(config && config.preset && config.preset.consumer);
  if (lockedToLogin && address && config.user && address.toLowerCase() !== config.user.toLowerCase()) {
    console.warn(`[MAILER] ${config.label} only sends as the login account — From "${address}" changed to "${config.user}".`);
    address = config.user;
  }

  return { name, address };
};

/**
 * From header for the configured free mail account
 * @returns {{name: string, address: string}}
 */
export const getFromHeader = (senderName, senderEmail) => {
  const config = getSmtpConfig();
  return buildFromHeader(config ? config.user : "", senderName, senderEmail);
};

/**
 * Real SMTP transport when free mail is configured, otherwise a preview transport
 * that renders the message to the log instead of sending it
 * @returns {Object} - nodemailer transporter
 */
export const getMailerTransport = () =>
  getTransport() || nodemailer.createTransport({ jsonTransport: true });

/**
 * Send an email through the free SMTP account
 */
const sendViaSmtp = async ({
  recipients,
  subject,
  htmlContent,
  textContent,
  senderName,
  senderEmail,
  replyTo,
  cc,
  bcc,
  attachments,
  tags
}) => {
  const config = getSmtpConfig();
  const transport = getTransport();

  const from = buildFromHeader(config.user, senderName, senderEmail);

  const mailOptions = {
    from: { name: from.name, address: from.address },
    to: recipients,
    subject: subject || "(no subject)",
    html: htmlContent,
    text: textContent || String(htmlContent || "").replace(/<[^>]*>/g, ""),
    cc: normalizeList(cc),
    bcc: normalizeList(bcc),
    replyTo: clean(replyTo) || from.address,
    headers: {
      "X-Mail-Provider": "smtp",
      ...(tags && tags.length ? { "X-Mail-Tags": tags.join(",") } : {})
    },
    attachments: (attachments || []).map((att) => ({
      filename: att.name || att.filename || "attachment",
      content: att.content,
      encoding: "base64",
      contentType: att.type || att.contentType || "application/octet-stream"
    }))
  };

  const info = await transport.sendMail(mailOptions);

  return {
    success: true,
    messageId: info.messageId,
    provider: "smtp",
    response: {
      accepted: normalizeList(info.accepted),
      rejected: normalizeList(info.rejected),
      response: info.response
    }
  };
};

/**
 * Translate raw provider failures into one actionable line for the CRM UI.
 * @param {Error} error
 * @param {string} provider
 * @returns {string|null}
 */
export const explainProviderError = (error, provider) => {
  const msg = String((error && error.message) || "");

  if (/unrecogni[sz]ed ip|authoris?ed ip|ip address/i.test(msg)) {
    return "Brevo is blocking this server's IP address. Open app.brevo.com > Security > Authorized IPs and switch IP restriction off (or add the server IP). Note that a Render server gets a new outbound IP on every restart, so a single allowlist entry breaks again soon.";
  }
  if (provider === "brevo" && /invalid api key|authentication failed|\b401\b/i.test(msg)) {
    return "Brevo rejected the API key. Check that BREVO_API_KEY in the backend environment starts with xkeysib- and is still active.";
  }
  if (/not (been )?verif|sender.*(domain|email).*(invalid|not)|inactive account/i.test(msg)) {
    return "The sender address or domain is not verified with Brevo. Confirm it under Settings > Senders & Domains.";
  }
  if (/535|username and password not accepted|invalid login/i.test(msg)) {
    return "The mail account rejected the password. Gmail, Outlook and Yahoo need a 16-character App Password, not the normal sign-in password.";
  }
  if (/\b429\b|quota|daily limit|too many/i.test(msg)) {
    return "The mail account reached its daily sending limit. Wait for it to reset, or add a second provider.";
  }
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH/i.test(msg)) {
    return "The mail server could not be reached. Check SMTP_HOST, SMTP_PORT and the server's network access.";
  }
  return null;
};

/**
 * Providers expect a bare email address, but callers often pass the display-name form
 * ("Kleardocs" <mail@kleardocs.com>) straight from SMTP_FROM. Split it so neither the
 * SMTP nor the Brevo payload receives an invalid address.
 * @param {Object} params
 * @returns {Object}
 */
export const normalizeSender = (params) => {
  const displayName = parseDisplayName(params.senderEmail);
  return {
    ...params,
    senderEmail: parseAddress(params.senderEmail) || clean(params.senderEmail),
    senderName: clean(params.senderName) || displayName || "",
    replyTo: parseAddress(params.replyTo) || clean(params.replyTo)
  };
};

/**
 * Send an email using whichever mail provider is configured.
 * Keeps the same argument shape as sendEmailViaBrevo so callers do not change.
 * @returns {Promise<Object>} - { success, messageId, provider, ... }
 */
export const sendMail = async (params) => {
  const { to, toArray, subject, htmlContent } = params;

  const recipients = normalizeList(toArray && toArray.length ? toArray : to);
  if (recipients.length === 0) {
    throw new ApiError(400, "At least one recipient email is required");
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const invalidEmails = recipients.filter((email) => !emailRegex.test(email));
  if (invalidEmails.length > 0) {
    throw new ApiError(400, `Invalid email format: ${invalidEmails.join(", ")}`);
  }

  if (!htmlContent) {
    throw new ApiError(400, "Email body is empty — nothing to send");
  }

  const provider = resolveMailProvider();

  if (!provider) {
    throw new ApiError(
      503,
      "Email is not configured. Add SMTP_USER and SMTP_PASS (free Gmail app password) or BREVO_API_KEY to the backend environment."
    );
  }

  const payload = normalizeSender({ ...params, toArray: recipients });

  try {
    if (provider === "smtp") {
      const result = await sendViaSmtp(payload);
      console.log(`[MAILER] Sent via free SMTP (${payload.subject ? payload.subject.slice(0, 60) : "no subject"}) -> ${result.messageId}`);
      return result;
    }

    const result = await sendEmailViaBrevo(payload);
    return { ...result, provider: "brevo" };
  } catch (error) {
    // Free SMTP account exhausted its daily quota / blocked -> try Brevo if available
    const smtpQuotaError = provider === "smtp" && isBrevoConfigured() && /quota|daily|rate|452|550|EAID|Too many/i.test(error.message || "");
    if (smtpQuotaError) {
      console.warn("[MAILER] SMTP failed, falling back to Brevo:", error.message);
      const result = await sendEmailViaBrevo(payload);
      return { ...result, provider: "brevo" };
    }

    const friendly = explainProviderError(error, provider);
    if (friendly) {
      console.error(`[MAILER] ${provider} rejected the request:`, error.message);
      throw new ApiError(502, friendly);
    }

    if (error instanceof ApiError) throw error;

    console.error("[MAILER ERROR]", error);
    throw new ApiError(500, `Email sending failed: ${error.message}`);
  }
};

/**
 * Validate mail configuration (used by GET /api/v1/emails/status)
 * @returns {Object} - { isValid, provider, errors, warnings }
 */
export const validateMailConfig = () => {
  const result = { isValid: true, provider: resolveMailProvider(), errors: [], warnings: [] };
  const smtp = getSmtpConfig();

  if (!result.provider) {
    result.isValid = false;
    result.errors.push("No mail provider configured. Set SMTP_USER + SMTP_PASS (any free Gmail/Outlook/Yahoo/Zoho id) or BREVO_API_KEY.");
    return result;
  }

  if (result.provider === "smtp") {
    if (!process.env.SMTP_PASS && !process.env.MAIL_PASSWORD) {
      result.isValid = false;
      result.errors.push("SMTP_PASS is missing — free providers need an App Password, not the normal login password.");
    }
    if (smtp && !smtp.preset && !clean(process.env.SMTP_HOST)) {
      result.isValid = false;
      result.errors.push(`${smtp.user} is not a recognised free provider — set SMTP_HOST (for example smtp.zoho.in for a kleardocs.com mailbox).`);
    } else if (smtp && !smtp.preset) {
      result.warnings.push(`Using SMTP_HOST ${smtp.host} for ${smtp.user} — no free-provider preset matched.`);
    }
    // An explicit SMTP_HOST that contradicts the account domain is the usual cause of
    // "worked yesterday" reports after someone swaps the mail id but not the host.
    if (smtp && smtp.preset && clean(process.env.SMTP_HOST) && clean(process.env.SMTP_HOST) !== smtp.preset.host) {
      result.warnings.push(`SMTP_HOST ${smtp.host} is not the ${smtp.preset.label} server (${smtp.preset.host}) — clearing SMTP_HOST lets it be detected automatically.`);
    }
    if (smtp && parseAddress(smtp.user) !== smtp.user) {
      result.warnings.push("SMTP_USER should be a plain email address (no display name or angle brackets).");
    }
    if (smtp && Number(smtp.port) === 465 && smtp.secure === false) {
      result.warnings.push("Port 465 uses SSL — set SMTP_SECURE=true.");
    }
  } else {
    if (!clean(process.env.BREVO_SENDER_EMAIL) && !clean(process.env.MAIL_SENDER_EMAIL)) {
      result.warnings.push("BREVO_SENDER_EMAIL is not set. Will need to be provided per email.");
    }
  }

  return result;
};

/**
 * Verify the SMTP connection with the configured free mail account
 * @returns {Promise<Object>}
 */
export const verifySmtpConnection = async () => {
  const config = getSmtpConfig();
  if (!config) {
    return { connected: false, error: "SMTP not configured (SMTP_USER / SMTP_PASS missing)" };
  }

  try {
    await getTransport().verify();
    return { connected: true, account: config.user, provider: config.label || "custom", host: config.host, port: config.port };
  } catch (error) {
    return { connected: false, account: config.user, provider: config.label || "custom", host: config.host, error: error.message };
  }
};

export default {
  sendMail,
  getSmtpConfig,
  getTransport,
  getMailerTransport,
  getFromHeader,
  parseAddress,
  detectSmtpPreset,
  normalizeSender,
  explainProviderError,
  isSmtpConfigured,
  isBrevoConfigured,
  resolveMailProvider,
  validateMailConfig,
  verifySmtpConnection
};
