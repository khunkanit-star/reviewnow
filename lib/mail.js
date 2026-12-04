import nodemailer from 'nodemailer';

// Microsoft personal mailboxes require a delegated OAuth token for SMTP.
export async function sendSignInCode(email, code) {
  const { SMTP_HOST, SMTP_FROM, SMTP_USER, SMTP_PASSWORD, SMTP_AUTH_METHOD,
    MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_REFRESH_TOKEN } = process.env;
  if (!SMTP_HOST || !SMTP_FROM || !SMTP_USER) throw new Error('SMTP not configured');
  let auth;
  if (SMTP_AUTH_METHOD === 'microsoft-oauth2') {
    if (!MICROSOFT_CLIENT_ID || !MICROSOFT_REFRESH_TOKEN) throw new Error('Microsoft SMTP authorization not configured');
    const params = new URLSearchParams({ client_id: MICROSOFT_CLIENT_ID, grant_type: 'refresh_token',
      refresh_token: MICROSOFT_REFRESH_TOKEN, scope: 'https://outlook.office.com/SMTP.Send offline_access' });
    if (MICROSOFT_CLIENT_SECRET) params.set('client_secret', MICROSOFT_CLIENT_SECRET);
    const response = await fetch('https://login.microsoftonline.com/consumers/oauth2/v2.0/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params,
    });
    if (!response.ok) throw new Error('Microsoft SMTP token refresh failed');
    const result = await response.json();
    if (!result.access_token) throw new Error('Microsoft SMTP token refresh returned no access token');
    auth = { type: 'OAuth2', user: SMTP_USER, accessToken: result.access_token };
  } else {
    if (!SMTP_PASSWORD) throw new Error('SMTP password not configured');
    auth = { user: SMTP_USER, pass: SMTP_PASSWORD };
  }
  const port = Number(process.env.SMTP_PORT || 587);
  await nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465, auth })
    .sendMail({ from: SMTP_FROM, to: email, subject: 'Your ReviewNow sign-in code',
      text: `Your ReviewNow code is ${code}. It expires in 10 minutes.` });
}
