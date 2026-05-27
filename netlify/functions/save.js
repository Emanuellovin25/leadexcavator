exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const ADMIN_PASS   = process.env.ADMIN_PASS;
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SVC = process.env.SUPABASE_SVC;

  let body;
  try { body = JSON.parse(event.body); } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  if (!body.password || body.password !== ADMIN_PASS) {
    return { statusCode: 401, body: 'Unauthorized' };
  }

  // check: true = doar verificare parolă, fără scriere
  if (body.check) return { statusCode: 200, body: 'OK' };

  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/landing_content?id=eq.1`, {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_SVC,
        Authorization: `Bearer ${SUPABASE_SVC}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ content: body.content, updated_at: new Date().toISOString() }),
    });
    if (!r.ok && r.status !== 204) throw new Error(await r.text());
    return { statusCode: 200, body: 'OK' };
  } catch (e) {
    return { statusCode: 500, body: e.message };
  }
};
