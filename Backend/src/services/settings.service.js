import EmailLog from "../models/EmailLog.model.js";
import SystemSetting from "../models/SystemSetting.model.js";

const getDateMatch = (startDate, endDate) => {
  const match = {};
  if (startDate || endDate) {
    match.date = {};
    if (startDate) match.date.$gte = new Date(startDate);
    if (endDate) match.date.$lte = new Date(`${endDate}T23:59:59.999Z`);
  }
  return match;
};

export const getEmailCountStats = async (startDate, endDate) => {
  const match = getDateMatch(startDate, endDate);

  const total = await EmailLog.countDocuments(match);
  
  const dailyAgg = await EmailLog.aggregate([
    { $match: match },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } }, count: { $sum: 1 } } },
    { $project: { _id: 0, date: "$_id", count: 1 } },
    { $sort: { date: 1 } }
  ]);

  return {
    total,
    data: dailyAgg
  };
};

export const DEFAULT_FIRM_DETAILS = {
  firmName: "M/s. MURMURIA & ASSOCIATES",
  firmRegistrationNumber: "316188E",
  firmAddress: "NETAJI NAGAR, NSC BOSE, KOLKATA, 700090",
  proprietorName: "CA Sunil Murmuria",
  membershipNumber: "052943",
};

// Values seeded for the previous firm (Jagjyot Singh & Associates). A stored value
// equal to one of these is treated as unset and replaced by the new CA defaults.
const LEGACY_FIRM_VALUES = {
  firmName: ["m/s. jagjyot singh and associates", "m/s. jagjyot singh and associates."],
  firmRegistrationNumber: ["333567e"],
  firmAddress: ["plot 51, block bb - 102, shantipally, sarat park, kolkata - 700107"],
  proprietorName: ["ca jagjyot singh"],
  membershipNumber: ["319799"],
};

const normalizeFirmText = (value) =>
  String(value || "").trim().replace(/[–—]/g, "-").replace(/\s+/g, " ").toLowerCase();

const resolveFirmField = (key, value) => {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || LEGACY_FIRM_VALUES[key].includes(normalizeFirmText(trimmed))) {
    return DEFAULT_FIRM_DETAILS[key];
  }
  return trimmed;
};

export const getSystemSettings = async () => {
  let settings = await SystemSetting.findOne();
  if (!settings) {
    settings = await SystemSetting.create({});
    return settings;
  }
  let changed = false;
  for (const key of Object.keys(DEFAULT_FIRM_DETAILS)) {
    const resolved = resolveFirmField(key, settings[key]);
    if (resolved !== String(settings[key] ?? "").trim()) {
      settings[key] = resolved;
      changed = true;
    }
  }
  if (changed) await settings.save();
  return settings;
};

export const getFirmDetails = async () => {
  try {
    const settings = await getSystemSettings();
    const details = {};
    for (const key of Object.keys(DEFAULT_FIRM_DETAILS)) {
      details[key] = resolveFirmField(key, settings[key]);
    }
    details.signatureImage = settings.signatureImage || "";
    details.stampImage = settings.stampImage || "";
    return details;
  } catch (e) {
    console.error("Error fetching firm settings:", e);
    return { ...DEFAULT_FIRM_DETAILS, signatureImage: "", stampImage: "" };
  }
};

export const updateSystemSettings = async (data) => {
  let settings = await SystemSetting.findOne();
  if (!settings) {
    settings = new SystemSetting({});
  }
  
  const fields = [
    "invoicePrefix", "invoiceStartingNumber", "emailFromName", "fromEmail",
    "invoiceTemplate", "gstTemplate", "ptaxTemplate", "startupIndiaTemplate",
    "inc20Template", "recurringInvoiceTemplate", "serviceListTemplate",
    "websiteTemplate", "isoTemplate", "firmName", "firmRegistrationNumber",
    "firmAddress", "proprietorName", "membershipNumber"
  ];

  for (const f of fields) {
      if (data[f] !== undefined) settings[f] = data[f];
  }

  for (const key of ["signatureImage", "stampImage"]) {
    if (data[key] === undefined) continue;
    const value = String(data[key] ?? "").trim();
    if (value === "") {
      settings[key] = "";
    } else if (
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) &&
      value.length <= 4 * 1024 * 1024
    ) {
      settings[key] = value;
    } else {
      const err = new Error("Image must be a PNG/JPG/WebP data URL under 3 MB");
      err.statusCode = 400;
      throw err;
    }
  }

  await settings.save();
  return settings;
};
