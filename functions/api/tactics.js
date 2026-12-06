// functions/api/tactics.js
const KV_KEY = 'freaks_tactics_all_v1';
const ADMIN_PASSCODE = 'freaks2026';

export async function onRequestGet(context) {
  const { env } = context;
  try {
    if (!env.TACTICS_KV) {
      return jsonResponse({ error: 'KV binding TACTICS_KV is not configured' }, 500);
    }
    const raw = await env.TACTICS_KV.get(KV_KEY);
    const tactics = raw ? JSON.parse(raw) : [];
    return jsonResponse({ tactics, syncedAt: Date.now() }, 200);
  } catch (err) {
    return jsonResponse({ error: 'Failed to load tactics', detail: err.message }, 500);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    if (!env.TACTICS_KV) {
      return jsonResponse({ error: 'KV binding TACTICS_KV is not configured' }, 500);
    }

    const body = await request.json();
    const action = body.action; // 'add' | 'delete' | 'merge' | 'resetAll'

    const raw = await env.TACTICS_KV.get(KV_KEY);
    let tactics = raw ? JSON.parse(raw) : [];

    if (action === 'add') {
      const item = body.tactic;
      if (!item || !item.id || !item.title || !Array.isArray(item.steps)) {
        return jsonResponse({ error: 'Invalid tactic payload' }, 400);
      }
      // 重複ID防止（同一IDがあれば更新、なければ先頭追加）
      const idx = tactics.findIndex(t => t.id === item.id);
      if (idx >= 0) {
        tactics[idx] = item;
      } else {
        tactics.unshift(item);
      }
    } else if (action === 'delete') {
      const { id, author, passcode } = body;
      const target = tactics.find(t => t.id === id);
      if (!target) {
        return jsonResponse({ error: 'Tactic not found' }, 404);
      }
      const isAdmin = passcode === ADMIN_PASSCODE;
      if (!isAdmin && target.author !== author) {
        return jsonResponse({ error: 'Permission denied' }, 403);
      }
      tactics = tactics.filter(t => t.id !== id);
    } else if (action === 'merge') {
      const incoming = Array.isArray(body.tactics) ? body.tactics : [];
      const existingIds = new Set(tactics.map(t => t.id));
      let addedCount = 0;
      incoming.forEach(item => {
        if (item && item.id && item.title && Array.isArray(item.steps) && !existingIds.has(item.id)) {
          tactics.push(item);
          existingIds.add(item.id);
          addedCount++;
        }
      });
      await env.TACTICS_KV.put(KV_KEY, JSON.stringify(tactics));
      return jsonResponse({ tactics, addedCount }, 200);
    } else if (action === 'resetAll') {
      if (body.passcode !== ADMIN_PASSCODE) {
        return jsonResponse({ error: 'Admin passcode required' }, 403);
      }
      tactics = [];
    } else {
      return jsonResponse({ error: 'Unknown action' }, 400);
    }

    await env.TACTICS_KV.put(KV_KEY, JSON.stringify(tactics));
    return jsonResponse({ tactics, syncedAt: Date.now() }, 200);
  } catch (err) {
    return jsonResponse({ error: 'Failed to update tactics', detail: err.message }, 500);
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}
