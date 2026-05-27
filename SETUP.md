# Lead Excavator — Setup Guide

Complete setup takes ~15 minutes. Follow in order.

---

## 1. Supabase — Create Table

1. Go to [supabase.com](https://supabase.com) → create a free account → New Project
2. Open **SQL Editor** and run:

```sql
-- Create the content table
CREATE TABLE landing_content (
  id        int PRIMARY KEY DEFAULT 1,
  content   jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);

-- Insert the empty row (only ever 1 row)
INSERT INTO landing_content (id, content) VALUES (1, '{}'::jsonb);

-- Row Level Security
ALTER TABLE landing_content ENABLE ROW LEVEL SECURITY;

-- Public can read (for landing page)
CREATE POLICY "public_read" ON landing_content
  FOR SELECT USING (true);

-- Only service_role can write (admin panel uses service_role key)
-- No extra policy needed — service_role bypasses RLS by default
```

3. Go to **Project Settings → API** and copy:
   - **Project URL** (e.g. `https://abcdefgh.supabase.co`)
   - **anon / public key**  ← for landing page
   - **service_role / secret key**  ← for admin panel (keep private!)

---

## 2. Configure the Files

### landing.html — bottom of file, find the CMS block:
```js
const _URL = 'YOUR_SUPABASE_URL';
const _KEY = 'YOUR_ANON_KEY';
```
Replace both values with your actual keys from step 1.

### admin.html — top of file, find the config block:
```js
const SUPABASE_URL  = 'YOUR_SUPABASE_URL';
const SUPABASE_SVC  = 'YOUR_SERVICE_ROLE_KEY';
const ADMIN_PASS    = 'parolaTA_admin2024';
```
Replace with your URL, service_role key, and choose a strong password.

> ⚠️ `admin.html` uses the **service_role** key — never put this on a public URL.  
> Host `admin.html` on a password-protected page, or just open it locally from your computer.

---

## 3. Deploy to Netlify

1. Go to [netlify.com](https://netlify.com) → sign up (free)
2. Click **"Add new site" → "Deploy manually"**
3. Drag and drop your **Lead Excavator folder** onto the upload area
4. Netlify gives you a URL like `https://amazing-name-123.netlify.app`
5. Test it — your landing page should load

To update the site later: drag and drop the folder again on the same site.

---

## 4. Connect Your Namecheap Domain

### On Netlify:
1. Go to your site → **Domain management → Add custom domain**
2. Type your domain (e.g. `leadexcavator.io`) → Verify
3. Netlify will show you **nameservers** (4 addresses like `dns1.p01.nsone.net`)

### On Namecheap:
1. Log in → **Domain List** → click **Manage** next to your domain
2. Go to **Nameservers** tab
3. Switch from "Namecheap BasicDNS" to **"Custom DNS"**
4. Enter the 4 nameservers Netlify gave you
5. Save

DNS propagation takes 10 minutes to 24 hours. After that, your domain points to Netlify.

### Enable HTTPS (free):
Back in Netlify → Domain management → scroll down → **"Verify DNS configuration"** → **"Provision certificate"**. Netlify handles SSL automatically via Let's Encrypt.

---

## 5. Using the Admin Panel

Open `admin.html` in your browser (locally or via a private URL).

1. Enter your admin password
2. Click a section in the left sidebar
3. Edit any field
4. Click **"Salvează"** (Save)
5. Reload your landing page — changes are live instantly

Changes are stored in Supabase and load from any device within seconds.

---

## File Reference

| File | Purpose |
|------|---------|
| `landing.html` | Public landing page |
| `admin.html` | CMS admin panel (private) |
| `SETUP.md` | This guide |

---

## Troubleshooting

**Admin panel shows "Eroare la salvare"**  
→ Check that `SUPABASE_URL` and `SUPABASE_SVC` (service_role key) are correct in `admin.html`

**Landing page doesn't load CMS content**  
→ Check that `_URL` and `_KEY` (anon key) are correct in `landing.html`  
→ Check browser console for errors  
→ Make sure the SQL from Step 1 was run and the row with `id=1` exists

**Domain not working after Namecheap change**  
→ DNS can take up to 48h. Check propagation at [whatsmydns.net](https://www.whatsmydns.net)

**Want to reset all content to defaults**  
→ Run in Supabase SQL Editor: `UPDATE landing_content SET content = '{}'::jsonb WHERE id = 1;`  
→ The landing page will fall back to the hardcoded HTML values
