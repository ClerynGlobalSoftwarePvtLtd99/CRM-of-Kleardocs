import mongoose from "mongoose";

const systemSettingSchema = new mongoose.Schema({
  invoicePrefix: { type: String, default: "INV-24-25" },
  invoiceStartingNumber: { type: Number, default: 10835 },
  emailFromName: { type: String, default: "Kleardocs" },
  fromEmail: { type: String, default: "kleardocssolutions@gmail.com" },
  
  invoiceTemplate: { type: String },
  gstTemplate: { type: String, default: "GST Filing" },
  ptaxTemplate: { type: String, default: "Professional Tax" },
  startupIndiaTemplate: { type: String, default: "Startup India Promotion" },
  inc20Template: { type: String, default: "INC 20A Reminder" },
  recurringInvoiceTemplate: { type: String, default: "Next Quarter Payment" },
  serviceListTemplate: { type: String, default: "Startup India Registration" },
  websiteTemplate: { type: String, default: "Website" },
  isoTemplate: { type: String, default: "Service List" },
  
  // Firm Details (For Reports)
  firmName: { type: String, default: "M/s. MURMURIA & ASSOCIATES" },
  firmRegistrationNumber: { type: String, default: "316188E" },
  firmAddress: { type: String, default: "NETAJI NAGAR, NSC BOSE, KOLKATA, 700090" },
  proprietorName: { type: String, default: "CA Sunil Murmuria" },
  membershipNumber: { type: String, default: "052943" },

  // Uploaded CA signature and stamp (data URLs) used on the Consent Letter
  signatureImage: { type: String, default: "" },
  stampImage: { type: String, default: "" }
}, { timestamps: true });

export default mongoose.model("SystemSetting", systemSettingSchema);
