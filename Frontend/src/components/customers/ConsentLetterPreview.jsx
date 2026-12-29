import React, { forwardRef } from 'react';
import logo from '../../assets/Consent Letter/MurmuriaLogo.jpeg';
import signature from '../../assets/Consent Letter/MurmuriaSignature.png';
import stamp from '../../assets/Consent Letter/MurmuriaStamp.png';

const ORDINAL_SUFFIXES = ['th', 'st', 'nd', 'rd'];

const ordinalSuffix = (day) => {
  const v = day % 100;
  return ORDINAL_SUFFIXES[(v - 20) % 10] || ORDINAL_SUFFIXES[v] || ORDINAL_SUFFIXES[0];
};

const parseDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const str = String(value).trim();
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(str);
  if (dmy) {
    const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return isNaN(d.getTime()) ? null : d;
  }
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (ymd) {
    const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
};

const OrdinalDate = ({ d, padded = false, withComma = false }) => {
  const day = d.getDate();
  return (
    <>
      {padded ? String(day).padStart(2, '0') : day}
      <sup style={{ fontSize: '0.67em' }}>{ordinalSuffix(day)}</sup>{' '}
      {d.toLocaleString('en-IN', { month: 'long' })}
      {withComma ? ',' : ''} {d.getFullYear()}
    </>
  );
};

const ConsentLetterPreview = forwardRef(({ customer, firmDetails, date }, ref) => {
  const letterDate = parseDate(date) || new Date();
  const incorporationDate = parseDate(customer.incorporationDate);

  const companyName = customer.companyName || customer.name || 'COMPANY NAME';
  const companyAddress =
    customer.address ||
    customer.registeredAddress ||
    customer.registeredOfficeAddress ||
    customer.fullAddress ||
    'Address N/A';

  const firm = {
    firmName: firmDetails?.firmName?.trim() || 'M/s. MURMURIA & ASSOCIATES',
    firmRegistrationNumber: firmDetails?.firmRegistrationNumber?.trim() || '316188E',
    firmAddress: firmDetails?.firmAddress?.trim() || 'NETAJI NAGAR, NSC BOSE, KOLKATA, 700090',
    proprietorName: firmDetails?.proprietorName?.trim() || 'CA Sunil Murmuria',
    membershipNumber: firmDetails?.membershipNumber?.trim() || '052943',
  };
  const firmShortName = firm.firmName.replace(/^\s*M\/s\.?\s*/i, '').trim();
  const signatureSrc = firmDetails?.signatureImage || signature;
  const stampSrc = firmDetails?.stampImage || stamp;

  // Financial year ends on 31st March following the incorporation date
  const fyRef = incorporationDate || new Date();
  const financialYearEndYear =
    fyRef.getMonth() >= 3 ? fyRef.getFullYear() + 1 : fyRef.getFullYear();
  const financialYearEndLabel = `31st March ${financialYearEndYear}`;

  const fixedSignDate = `${String(letterDate.getDate()).padStart(2, '0')}/${String(
    letterDate.getMonth() + 1
  ).padStart(2, '0')}/${letterDate.getFullYear()}`;

  const blockStyle = { marginBottom: '14.65pt' };

  return (
    <div
      ref={ref}
      className="bg-white !text-black shadow-xl w-full max-w-[8.27in] min-h-[11.69in] mx-auto flex flex-col print:shadow-none print:m-0"
      style={{
        fontFamily: 'Calibri, "Segoe UI", Arial, Helvetica, sans-serif',
        fontSize: '12pt',
        lineHeight: '14.65pt',
        color: '#000000',
        padding: '0.5in',
      }}
    >
      {/* Header with Logo and Firm Name */}
      <div className="relative shrink-0" style={{ height: '38pt' }}>
        <img
          src={logo}
          alt={firmShortName}
          style={{
            position: 'absolute',
            left: '-22.5pt',
            top: '-22.1pt',
            width: '67.5pt',
            height: '48.7pt',
          }}
        />
        <div
          className="font-bold"
          style={{
            position: 'absolute',
            left: '52.6pt',
            top: '-19pt',
            fontSize: '18pt',
            lineHeight: '21pt',
            whiteSpace: 'nowrap',
          }}
        >
          <div>{firmShortName.toUpperCase()}</div>
          <div>CHARTERED ACCOUNTANTS</div>
        </div>
      </div>

      {/* Recipient */}
      <div style={blockStyle}>
        <p className="m-0 font-bold">TO,</p>
        <p className="m-0">THE BOARD OF DIRECTORS</p>
        <p className="m-0 font-bold">{companyName}</p>
      </div>

      {/* Address */}
      <p className="m-0" style={blockStyle}>
        {companyAddress}
      </p>

      {/* Date */}
      <p className="m-0" style={blockStyle}>
        Date: <OrdinalDate d={letterDate} withComma />
      </p>

      {/* Subject */}
      <p className="m-0" style={blockStyle}>
        <span className="font-bold">Subject:</span> Consent to act as First Auditor and Certificate
        under Section 139(6) of the Companies Act, 2013.
      </p>

      {/* Salutation */}
      <p className="m-0" style={blockStyle}>
        Dear Sir/Madam,
      </p>

      {/* Body 1 */}
      <p className="m-0 text-justify" style={blockStyle}>
        We, <span className="font-bold">{firm.firmName}</span>, Chartered
        Accountants, hereby give our consent to be appointed as the{' '}
        <span className="font-bold">First Auditor</span> of{' '}
        <span className="font-bold">{companyName}</span> under{' '}
        <span className="font-bold">Section 139(6)</span> of the Companies Act, 2013, for the
        financial year commencing from{' '}
        {incorporationDate ? (
          <span className="font-bold">
            <OrdinalDate d={incorporationDate} padded /> (Date of Incorporation)
          </span>
        ) : (
          <span className="font-bold">N/A</span>
        )}{' '}
        to <span className="font-bold">{financialYearEndLabel}</span>.
      </p>

      {/* Body 2 */}
      <p className="m-0" style={blockStyle}>
        Further, pursuant to the provisions of <span className="font-bold">Section 139(6)</span> and{' '}
        <span className="font-bold">Rule 4 of the Companies (Audit and Auditors) Rules, 2014</span>,
        we hereby certify that:
      </p>

      {/* Declarations */}
      <ol className="list-decimal m-0" style={{ paddingLeft: '36pt', marginBottom: '14.65pt' }}>
        <li>
          We satisfy the eligibility criteria as specified under{' '}
          <span className="font-bold">Section 141</span> of the Companies Act, 2013;
        </li>
        <li>
          We are not disqualified from being appointed as Auditor under the provisions of the{' '}
          <span className="font-bold">Companies Act, 2013</span>, the{' '}
          <span className="font-bold">Chartered Accountants Act, 1949</span>, and the rules or
          regulations made thereunder;
        </li>
        <li>
          The proposed appointment is in accordance with the provisions of the Companies Act, 2013;
        </li>
        <li>The proposed appointment is within the limits laid down under the Act;</li>
        <li>
          There are no pending proceedings relating to professional misconduct against the firm or
          any of its partners under the Chartered Accountants Act, 1949.
        </li>
      </ol>

      {/* Closing */}
      <p className="m-0" style={blockStyle}>
        We request you to kindly take the above on record and do the needful.
      </p>

      <div style={blockStyle}>
        <p className="m-0">Thanking You,</p>
        <p className="m-0">Yours faithfully,</p>
      </div>

      {/* Signatory with Signature and Stamp */}
      <div className="relative" style={{ height: '88pt' }}>
        <p className="m-0">For {firmShortName.toUpperCase()}</p>
        <p className="m-0">Chartered Accountants</p>
        <img
          src={signatureSrc}
          alt="Signature"
          style={{
            position: 'absolute',
            left: '0pt',
            top: '32.9pt',
            width: '160.3pt',
            height: '49.4pt',
          }}
        />
        <img
          src={stampSrc}
          alt="Stamp"
          style={{
            position: 'absolute',
            left: '175.8pt',
            top: '17.3pt',
            width: '94.4pt',
            height: '82.4pt',
          }}
        />
      </div>

      {/* Partner Details */}
      <div>
        <p className="m-0">FRN: {firm.firmRegistrationNumber}</p>
        <p className="m-0">{firm.proprietorName.toUpperCase()}</p>
        <p className="m-0">Membership No: {firm.membershipNumber}</p>
        <p className="m-0">Place: Kolkata</p>
        <p className="m-0">Date: {fixedSignDate}</p>
      </div>

      {/* Footer Address */}
      <div
        className="mt-auto text-center font-bold"
        style={{
          fontSize: '11pt',
          lineHeight: '13.4pt',
          paddingTop: '24pt',
          marginBottom: '-21pt',
        }}
      >
        {firm.firmAddress.toUpperCase()}
      </div>

      {/* Print Styles */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body * { visibility: hidden; }
          .print-section, .print-section * { visibility: visible; }
          .print-section {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          img { -webkit-print-color-adjust: exact; }
        }
      `}} />
    </div>
  );
});

ConsentLetterPreview.displayName = 'ConsentLetterPreview';

export default ConsentLetterPreview;
