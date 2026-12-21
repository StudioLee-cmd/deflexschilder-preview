export function kandidaatRoute() {
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY, KANDIDATEN_WEBHOOK_URL, KANDIDATEN_WEBHOOK_TOKEN } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !KANDIDATEN_WEBHOOK_URL || !KANDIDATEN_WEBHOOK_TOKEN) return null;
  return {
    ledger: `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/client_site_leads`,
    ledgerKey: SUPABASE_SERVICE_KEY,
    webhook: KANDIDATEN_WEBHOOK_URL,
    webhookToken: KANDIDATEN_WEBHOOK_TOKEN,
    testEmail: process.env.KANDIDATEN_TEST_EMAIL?.trim().toLowerCase(),
    testPhone: process.env.KANDIDATEN_TEST_PHONE?.replace(/\D/g, ''),
  };
}
