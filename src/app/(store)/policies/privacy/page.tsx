import React from 'react';

export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-950">Amazoo Privacy Notice</h1>
        <p className="text-sm leading-relaxed text-slate-600">
          Amazoo collects only the customer account, delivery address, and transaction reference data
          necessary to process orders, manage inventory reservations, and comply with payment
          reconciliation and audit requirements.
        </p>
        <p className="text-sm leading-relaxed text-slate-600">
          Passwords are hashed using cryptographic scrypt with unique per-user salts. Payment gateway
          credentials are encrypted at rest on the server via AES-256-GCM and never exposed to
          browser clients. Amazoo never collects or stores personal online banking passwords or OTPs.
        </p>
      </div>
    </div>
  );
}
