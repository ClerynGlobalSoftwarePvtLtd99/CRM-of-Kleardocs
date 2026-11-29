import EmailLog from "../models/EmailLog.model.js";
import { LeadHistory } from "../models/Lead.model.js";
import { getMailerTransport, getFromHeader, isSmtpConfigured } from "./mailer.service.js";
import path from "path";
import fs from "fs";
import { ApiError } from "../utils/response.js";

/**
 * Universal Template Parser
 * Replaces placeholders like {{name}} with actual data
 */
export const parseTemplate = (content, data) => {
  if (!content) return "";
  let parsed = content;
  
  // Standard placeholders
  const placeholders = {
    "{{name}}": data.name || data.customerName || "",
    "{{companyName}}": data.companyName || "",
    "{{phone}}": data.phone || "",
    "{{address}}": data.address || "",
    "{{invoiceNo}}": data.invoiceNo || "",
    "{{total}}": data.total || "",
    "{{due}}": data.due || "",
  };

  Object.entries(placeholders).forEach(([key, value]) => {
    parsed = parsed.replace(new RegExp(key, "g"), value);
  });

  return parsed;
};

/**
 * Log communication to History / EmailLog
 */
export const logCommunication = async ({ type, recipientId, recipientType, templateId, templateName, content, userId }) => {
  if (recipientType === "Lead") {
    await LeadHistory.create({
      lead: recipientId,
      type: "interaction",
      details: `${type} sent: ${templateName}`,
      notes: content.substring(0, 500), // Avoid massive logs
      createdBy: userId
    });
  } else {
    await EmailLog.create({
      customer: recipientId,
      template: templateId,
      templateName: templateName,
      date: new Date()
    });
  }
};

/**
 * Send Email with Attachment Support
 */
export const sendEmail = async ({ to, subject, html, customerId, leadId, templateId, templateName, userId, attachments = [] }) => {
  try {
    // Configure Transporter (free SMTP account, or JSON preview when unconfigured)
    const smtpReady = isSmtpConfigured();
    if (!smtpReady && process.env.NODE_ENV === "production") {
      // Never pretend to send in production - a preview transport reports success while
      // nothing leaves the server, which is how silent mail failures happen.
      throw new ApiError(
        503,
        "Email is not configured on this server. Add SMTP_USER and SMTP_PASS (free mail App Password) or send through Brevo."
      );
    }
    const transporter = getMailerTransport();
    if (!smtpReady) {
      console.log("[MAILER] SMTP not configured. Using JSON logger.");
    }

    // Standard Branded Wrapper
    const brandedHtml = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #eee; border-radius: 10px; overflow: hidden;">
        <!-- Header with Logo -->
        <div style="background-color: #f8f9fa; padding: 20px; text-align: center; border-bottom: 2px solid #e9ecef;">
          <img src="cid:companyLogo" alt="Kleardocs" style="max-height: 60px;" />
        </div>
        
        <!-- Main Content -->
        <div style="padding: 30px; text-align: justify;">
          ${html}
        </div>

        ${(html.toLowerCase().includes("qr") || html.toLowerCase().includes("payment") || html.toLowerCase().includes("account number")) && !html.includes("cid:paymentQR") && !html.includes("data:image/") ? `
        <!-- QR Code for Payment -->
        <div style="padding: 20px; text-align: center; background-color: #fffaf0; border-top: 1px dashed #ffd700;">
          <p style="font-weight: bold; color: #856404; margin-bottom: 15px;">Scan to Pay</p>
          <img src="cid:paymentQR" alt="Payment QR" style="max-width: 200px; border: 5px solid #fff; shadow: 0 4px 6px rgba(0,0,0,0.1);" />
          <p style="font-size: 12px; color: #666; margin-top: 10px;">Please share a screenshot after payment.</p>
        </div>
        ` : ''}

        <!-- Footer -->
        <div style="background-color: #343a40; color: #ffffff; padding: 20px; text-align: center; font-size: 13px;">
          <p style="margin: 0;">&copy; ${new Date().getFullYear()} <strong>Kleardocs Solutions Private Limited</strong>. All rights reserved.</p>
          <p style="margin: 5px 0 0 0; color: #adb5bd;">Compliance | Excellence | Integrity</p>
        </div>
      </div>
    `;

    // Format attachments for Nodemailer
    const formattedAttachments = attachments.map(filepath => {
      const fullPath = path.join(process.cwd(), "public", filepath);
      return {
        filename: path.basename(filepath),
        path: fullPath
      };
    });

    // Add Embedded Branding Images
    const logoPath = path.join(process.cwd(), "..", "Frontend", "src", "assets", "logo.png");
    const qrPath = path.join(process.cwd(), "..", "PaymentQR.jpeg");

    if (fs.existsSync(logoPath)) {
      formattedAttachments.push({
        filename: 'logo.png',
        path: logoPath,
        cid: 'companyLogo'
      });
    }

    if (fs.existsSync(qrPath) && (html.toLowerCase().includes("qr") || html.toLowerCase().includes("payment") || html.toLowerCase().includes("account number"))) {
      formattedAttachments.push({
        filename: 'PaymentQR.jpeg',
        path: qrPath,
        cid: 'paymentQR'
      });
    }

    const from = getFromHeader();

    const mailOptions = {
      from: { name: from.name, address: from.address },
      to,
      subject,
      html: brandedHtml,
      attachments: formattedAttachments
    };

    const info = await transporter.sendMail(mailOptions);
    
    if (!smtpReady) {
      console.log("[MAILER] PREVIEW:", JSON.stringify(info.message, null, 2));
    } else {
      console.log(`[MAILER] Email sent via ${from.address}: ${info.messageId}`);
    }

    await logCommunication({
      type: "Email",
      recipientId: customerId || leadId,
      recipientType: customerId ? "Customer" : "Lead",
      templateId,
      templateName,
      content: html,
      userId
    });

    return true;
  } catch (error) {
    console.error("[MAILER ERROR]", error);
    throw new ApiError(500, `Email failed to send: ${error.message}`);
  }
};

/**
 * Mock Send WhatsApp
 */
export const sendWhatsapp = async ({ phone, content, customerId, leadId, templateId, templateName, userId }) => {
  console.log(`[WHATSAPP] Sending message to ${phone}: ${content}`);
  
  await logCommunication({
    type: "WhatsApp",
    recipientId: customerId || leadId,
    recipientType: customerId ? "Customer" : "Lead",
    templateId,
    templateName,
    content,
    userId
  });

  return true;
};
