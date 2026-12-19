# PRANSETU Sentinel Email Templates & Custom Sender Setup

These templates replace the default generic **Supabase Auth / "Confirm your email address"** message with the official **PRANSETU Sentinel Access Protocol** branding.

## 1. Replace the Sender Name (`Supabase Auth` → `PRANSETU Sentinel Access`)
Supabase's built-in sender always displays **"Supabase Auth"** and caps the entire project to a few emails per hour.

Go to **Supabase Dashboard → project `pransetu` (`jdgypmmixkzamzcqdewk`) → Authentication → Email → SMTP Settings** and enable **Custom SMTP**:
- **Sender Name**: `PRANSETU Sentinel Access`
- **Sender Email**: your custom domain (e.g. `sentinel@pransetu.in` via Resend/Brevo) **or** your Gmail address (`nirmalyaghosh2127@gmail.com`)
- **Host / Port / User / Pass**:
  - **Gmail App Password (fastest, free)**: `smtp.gmail.com` · Port `465` · Username: your Gmail · Password: 16-char Google App Password
  - **Resend (recommended production, 3,000/mo free)**: `smtp.resend.com` · Port `465` · Username: `resend` · Password: `re_...` API key
  - **Brevo (300/day free)**: `smtp-relay.brevo.com` · Port `587` · SMTP login & key

Then under **Authentication → Rate Limits**, raise **Rate limit for sending emails** from default (`2`–`4`/hr) to **`100`+/hr**.

## 2. Apply the Branded Email Templates
In **Supabase Dashboard → Authentication → Email Templates**:

1. **Confirm signup** (for first-time applicants):
   - **Subject**: `Verify Your PRANSETU Sentinel Identity · Action Required`
   - **Body**: paste `01-confirm-signup.html`
   - Click **Save**

2. **Magic Link** (for returning operators & Founder sign-in):
   - **Subject**: `PRANSETU Sentinel · Confirm Your Desktop Sign-In`
   - **Body**: paste `02-magic-link.html`
   - Click **Save**

> Note: Once Custom SMTP + these templates are saved, the `"powered by Supabase ⚡"` footer and `"Supabase Auth"` sender name disappear completely, and unlimited concurrent users can sign in smoothly.
