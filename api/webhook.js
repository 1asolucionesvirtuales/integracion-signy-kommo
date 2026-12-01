/**
 * Webhook Middleware: Integración Kommo CRM ⇄ Signy Riscos
 * Desplegable en Vercel Serverless Functions
 */

const KOMMO_SUBDOMAIN = process.env.KOMMO_SUBDOMAIN || 'casasriscos';
const KOMMO_TOKEN = process.env.KOMMO_TOKEN || 'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiIsImp0aSI6IjljNTllYTQwYzVhNWQ1OTFjNTU1NjM0NWNmZDkzY2QzOTg4NTM0ZjYyNWI3NWEzMmMyMTkxN2NlNTU3NzY1MjFlNzdlYmNjMzg3MGEzNzZmIn0.eyJhdWQiOiIwNzMyNzIxMi1jOTBjLTQxMTgtYTk4Yi0wMmZmMWI3YmUzODQiLCJqdGkiOiI5YzU5ZWE0MGM1YTVkNTkxYzU1NTYzNDVjZmQ5M2NkMzk4ODUzNGY2MjViNzVhMzJjMjE5MTdjZTU1Nzc2NTIxZTc3ZWJjYzM4NzBhMzc2ZiIsImlhdCI6MTc5MDYxODU2NiwibmJmIjoxNzkwNjE4NTY2LCJleHAiOjE5MjQ5MDU2MDAsInN1YiI6IjczMDYxNjkiLCJncmFudF90eXBlIjoiIiwiYWNjb3VudF9pZCI6MzY0ODM5NjMsImJhc2VfZG9tYWluIjoia29tbW8uY29tIiwidmVyc2lvbiI6Miwic2NvcGVzIjpbImNybSIsImZpbGVzIiwiZmlsZXNfZGVsZXRlIiwibGlzdF9leHRlcm5hbF9tZXNzYWdlcyIsIm5vdGlmaWNhdGlvbnMiLCJwdXNoX25vdGlmaWNhdGlvbnMiLCJzZW5kX2V4dGVybmFsX21lc3NhZ2VzIiwidXNlcnNfYWN0aXZhdGUiLCJ1c2Vyc19hZGQiLCJ1c2Vyc19kZWFjdGl2YXRlIl0sImhhc2hfdXVpZCI6IjZkNThiNmI2LWQ5NmQtNDQwYy1iODIzLWY4NWVjMDM4ZDA3ZSIsImFwaV9kb21haW4iOiJhcGktZy5rb21tby5jb20ifQ.PhDQRJxM7x41nHyXC8kSAytjfErWROMfTjSMLqYjawudAm9huM6g59gL6OWbA1lmWUvFjxiWwZQ5KiLoKdtBj64JFxKJYPSFTQa_a_AGVWwjS8ih5oYh-PVN2wTsPiIgvhaTnTfAoy2U7F1J8MqAKXKUMf_h-C2tQeyKzMR6YuQbBvTSXdYSXnv3S5-b0IoPg0sycg5I3qTawqiHkveN1_jM4Woe4YsV0C96PK8tmy_rUDJOo5iunvYzh-LWfPTP2ZvmdWHPRV4OavOgfaBz20DM9hZpL-GVLF3fmjkuhla3bFKnuQYfvLr48SSDpEBOcoCbk-8ACPQwlHeuNh3Q7g';

const SIGNY_API_URL = process.env.SIGNY_API_URL || 'https://signy-api.proxy.beeceptor.com/signy/system/api_tools/';
const SIGNY_TOKEN = process.env.SIGNY_TOKEN || '28aeb4015e3ea66c85067d4727f9acc0467a319ee1715e60c09a4ca97bbe6dfc';
const SIGNY_CLIENT = process.env.SIGNY_CLIENT || 'signy_riscos';
const SIGNY_SERVICE = process.env.SIGNY_SERVICE || 'kommo_leads';

// Etiqueta oficial para evitar duplicados
const SYNCED_TAG = 'Sincronizado Signy';

// Cache en memoria para descartar peticiones casi instantáneas para el mismo lead
const recentlyProcessed = new Map();

// Blindaje absoluto: usuarios técnicos/soporte que NUNCA deben recibir tareas ni leads
const SUPPORT_USER_ID = 7306169; // Cristina Orozco (cuenta técnica API)
const BLOCKED_USER_IDS = new Set([SUPPORT_USER_ID, 0]);
const FALLBACK_ADMIN_USER_ID = 15276199; // Jehosua Luna Monterde (admin Casas Riscos)

const ADVISOR_NAME_TO_ID = {
  'estrella cruz': 13193551,
  'daniela martinez': 13193555,
  'carolina sánchez': 15556864,
  'carolina sanchez': 15556864,
  'jehosua luna': 15276199,
  'jehosua luna monterde': 15276199,
  'anette estudillo': 15851612,
  'lizbeth sánchez': 16148096,
  'lizbeth sanchez': 16148096,
  'mayram peña': 16148148,
  'mayram pena': 16148148
};

function isBlockedOrInvalidUser(userId) {
  const num = Number(userId);
  return !num || Number.isNaN(num) || BLOCKED_USER_IDS.has(num);
}

// Mapeo oficial de Asesores Kommo (ID de Usuario) -> Signy Username
const ADVISORS_MAP = {
  13193551: 'Estrella.Cruz',
  13193555: 'Daniela.Martinez',
  15556864: 'carolina.sanchez',
  15276199: 'jehosua.luna',
  'default': 'jehosua.luna'
};

// Catálogo de Orígenes permitidos en Signy
const VALID_ORIGINS = [
  'Chatbot',
  'Facebook',
  'Instagram',
  'Llamada',
  'Página Web',
  'Portales Inmobiliarios',
  'Remarketing Facebook',
  'Remarketing Instagram',
  'Tiktok',
  'Whatsapp',
  'WhatsApp Bot'
];

// Catálogo oficial y normalización de Desarrollos de Interés en Signy Riscos
const DEVELOPMENTS_MAP = {
  'condesa': 'CONDESA',
  'condesa ii': 'CONDESA II',
  'condesa iii': 'CONDESA III',
  'alpes': 'ALPES',
  'alpes ii': 'ALPES II',
  'adagio i': 'ADAGIO I',
  'allegro iii': 'ALLEGRO III',
  'intercity i': 'INTERCITY I',
  'intercity ii': 'INTERCITY II',
  'mirador': 'MIRADOR',
  'mirador ii': 'MIRADOR II',
  'grand cumbre mirador': 'GRAND CUMBRE MIRADOR',
  'vista alta': 'VISTA ALTA',
  'lantana': 'LANTANA',
  'casas riscos': 'CASAS RISCOS'
};

/**
 * Función principal Serverless (Vercel Handler)
 */
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Healthcheck GET
  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'ok',
      message: 'Middleware Kommo ⇄ Signy Riscos está activo y funcionando.',
      timestamp: new Date().toISOString()
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const leadIds = extractLeadIds(req.body);

    if (!leadIds || leadIds.length === 0) {
      return res.status(200).json({
        status: 'ignored',
        message: 'No se encontró ningún ID de lead en la solicitud.',
        receivedBody: req.body
      });
    }

    const results = [];

    // Procesar cada lead
    for (const leadId of leadIds) {
      try {
        const now = Date.now();
        const lastProcessed = recentlyProcessed.get(leadId);
        if (lastProcessed && (now - lastProcessed) < 30000) {
          console.log(`Lead ${leadId} procesado hace menos de 30s. Descartando llamada duplicada.`);
          results.push({ leadId, status: 'ignored', reason: 'debounce_duplicate' });
          continue;
        }

        recentlyProcessed.set(leadId, now);

        console.log(`Procesando Lead ID: ${leadId}`);
        const result = await processLead(leadId);
        results.push(result);
      } catch (leadError) {
        console.error(`Error procesando lead ${leadId}:`, leadError);
        results.push({ leadId, status: 'error', error: leadError.message });
      }
    }

    return res.status(200).json({
      status: 'ok',
      processed: results
    });

  } catch (err) {
    console.error('Error general en el Webhook:', err);
    return res.status(500).json({
      status: 'error',
      message: err.message
    });
  }
};

/**
 * Extrae los IDs de leads soportando Form URL-Encoded y JSON
 */
function extractLeadIds(body) {
  if (!body) return [];

  const ids = new Set();

  if (typeof body === 'string') {
    const regex = /leads\[(?:status|add|update)\]\[\d+\]\[id\]=(\d+)/g;
    let match;
    while ((match = regex.exec(body)) !== null) {
      ids.add(Number(match[1]));
    }
    const regexFallback = /\[id\]=(\d+)/g;
    while ((match = regexFallback.exec(body)) !== null) {
      ids.add(Number(match[1]));
    }
  }

  if (typeof body === 'object') {
    if (body.lead_id) ids.add(Number(body.lead_id));
    if (body.id) ids.add(Number(body.id));

    for (const key in body) {
      if (key.includes('[id]') || key.endsWith('.id') || key === 'id') {
        const val = Number(body[key]);
        if (!isNaN(val) && val > 0) ids.add(val);
      }
    }

    if (body.leads) {
      for (const action of ['status', 'add', 'update']) {
        if (Array.isArray(body.leads[action])) {
          body.leads[action].forEach(item => {
            if (item && item.id) ids.add(Number(item.id));
          });
        }
      }
    }
  }

  return Array.from(ids);
}

/**
 * Procesa la sincronización de un Lead individual
 */
async function processLead(leadId) {
  // 1. Obtener detalles del Lead desde Kommo
  const leadUrl = `https://${KOMMO_SUBDOMAIN}.kommo.com/api/v4/leads/${leadId}?with=contacts`;
  const leadRes = await fetch(leadUrl, {
    headers: {
      'Authorization': `Bearer ${KOMMO_TOKEN}`,
      'Content-Type': 'application/json'
    }
  });

  if (leadRes.status === 204) {
    return {
      leadId,
      status: 'ignored',
      reason: 'lead_not_found_204'
    };
  }

  if (!leadRes.ok) {
    const errText = await leadRes.text();
    throw new Error(`Error obteniendo lead de Kommo (${leadRes.status}): ${errText}`);
  }

  const lead = await leadRes.json();

  // 2. Extraer información del contacto
  let contactName = lead.name || 'Lead sin nombre';
  let contactPhone = '';
  let contactEmail = '';

  const mainContact = lead._embedded?.contacts?.[0];
  if (mainContact && mainContact.id) {
    const contactUrl = `https://${KOMMO_SUBDOMAIN}.kommo.com/api/v4/contacts/${mainContact.id}`;
    const contactRes = await fetch(contactUrl, {
      headers: {
        'Authorization': `Bearer ${KOMMO_TOKEN}`,
        'Content-Type': 'application/json'
      }
    });

    if (contactRes.ok && contactRes.status !== 204) {
      const contactData = await contactRes.json();
      if (contactData.name) contactName = contactData.name;

      if (contactData.custom_fields_values) {
        for (const cf of contactData.custom_fields_values) {
          if (cf.field_code === 'PHONE' || cf.field_name?.toLowerCase().includes('phone') || cf.field_name?.toLowerCase().includes('teléfono')) {
            contactPhone = cf.values?.[0]?.value || '';
          }
          if (cf.field_code === 'EMAIL' || cf.field_name?.toLowerCase().includes('email') || cf.field_name?.toLowerCase().includes('correo')) {
            contactEmail = cf.values?.[0]?.value || '';
          }
        }
      }
    }
  }

  // Limpiar y validar teléfono (mínimo 10 dígitos)
  let cleanPhone = (contactPhone || '').replace(/[^\d+]/g, '');
  if (cleanPhone.length < 10) {
    cleanPhone = '';
  }

  // Limpiar y validar correo electrónico (extrae formato válido y elimina caracteres como ": " o palabras previas)
  let cleanEmail = (contactEmail || '').trim();
  const emailMatch = cleanEmail.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) {
    cleanEmail = emailMatch[0].toLowerCase();
  } else {
    cleanEmail = '';
  }

  // Validación previa de datos obligatorios de contacto (al menos uno requerido)
  if (!cleanPhone && !cleanEmail) {
    const errorNote = '⚠️ No se pudo sincronizar con Signy Riscos:\n• Motivo: El contacto no cuenta con un teléfono válido (mínimo 10 dígitos) ni correo electrónico válido.';
    await addNoteToKommoLead(lead.id, errorNote);

    // Crear tarea pendiente para el asesor responsable
    const taskText = '⚠️ Completar datos para Signy: Agregar teléfono válido (mín. 10 dígitos) o correo electrónico al contacto.';
    await createTaskInKommo(lead.id, lead.responsible_user_id, taskText);

    return {
      leadId: lead.id,
      signyStatus: 'skipped_incomplete_contact',
      message: 'Falta teléfono y correo válidos'
    };
  }

  // 3. Extraer TODOS los desarrollos de interés seleccionados (campo multiselect 2452621) y el origen
  const selectedDevelopments = [];
  let origenLead = '';

  if (lead.custom_fields_values) {
    for (const cf of lead.custom_fields_values) {
      if (cf.field_id === 2452621 || cf.field_name?.toLowerCase().includes('desarrollo')) {
        if (Array.isArray(cf.values)) {
          cf.values.forEach(v => {
            const rawVal = (v.value || '').trim();
            if (rawVal) {
              const normalized = DEVELOPMENTS_MAP[rawVal.toLowerCase()] || rawVal.toUpperCase();
              if (!selectedDevelopments.includes(normalized)) {
                selectedDevelopments.push(normalized);
              }
            }
          });
        }
      }
      if (cf.field_id === 2442681 || cf.field_name?.toLowerCase().includes('fuente') || cf.field_name?.toLowerCase().includes('origen')) {
        origenLead = cf.values?.[0]?.value || '';
      }
    }
  }

  if (selectedDevelopments.length === 0) {
    selectedDevelopments.push('CONDESA');
  }

  // 4. Control inteligente de duplicados por desarrollo
  const existingTags = lead._embedded?.tags || [];
  const existingTagNames = existingTags.map(t => (t.name || '').toLowerCase().trim());
  const hasLegacyTag = existingTagNames.includes(SYNCED_TAG.toLowerCase());

  const alreadySyncedDevs = new Set();
  const backfilledTags = [];

  // A. Revisar si ya tiene etiquetas específicas "Signy: <desarrollo>"
  for (const tag of existingTags) {
    const tagName = (tag.name || '').trim();
    if (tagName.toLowerCase().startsWith('signy:')) {
      const devName = tagName.substring(6).trim();
      if (devName) alreadySyncedDevs.add(devName.toLowerCase());
    }
  }

  // B. Si tiene la etiqueta legacy histórica pero no las específicas, consultar notas de Kommo
  // para verificar qué desarrollos ya fueron enviados a Signy previamente y no duplicarlos
  if (hasLegacyTag) {
    try {
      const notesUrl = `https://${KOMMO_SUBDOMAIN}.kommo.com/api/v4/leads/${lead.id}/notes`;
      const notesRes = await fetch(notesUrl, {
        headers: {
          'Authorization': `Bearer ${KOMMO_TOKEN}`,
          'Content-Type': 'application/json'
        }
      });
      if (notesRes.ok && notesRes.status !== 204) {
        const notesData = await notesRes.json();
        const notes = notesData._embedded?.notes || [];
        for (const note of notes) {
          const text = (note.params?.text || '').toLowerCase();
          if (text.includes('sincronizado exitosamente con signy') || text.includes('id prospecto signy')) {
            for (const dev of selectedDevelopments) {
              if (text.includes(dev.toLowerCase())) {
                alreadySyncedDevs.add(dev.toLowerCase());
                backfilledTags.push(`Signy: ${dev}`);
              }
            }
          }
        }
      }
    } catch (notesErr) {
      console.warn('Error verificando notas históricas:', notesErr);
    }

    // Fallback: si solo tiene 1 desarrollo registrado y tenía la etiqueta legacy
    if (selectedDevelopments.length === 1 && alreadySyncedDevs.size === 0) {
      alreadySyncedDevs.add(selectedDevelopments[0].toLowerCase());
      backfilledTags.push(`Signy: ${selectedDevelopments[0]}`);
    }
  }

  // Filtrar desarrollos que realmente están pendientes
  const pendingDevelopments = selectedDevelopments.filter(dev => !alreadySyncedDevs.has(dev.toLowerCase()));

  if (pendingDevelopments.length === 0) {
    console.log(`Lead ${leadId} ya tiene todos sus desarrollos sincronizados en Signy (${selectedDevelopments.join(', ')}). Omitiendo.`);
    if (backfilledTags.length > 0) {
      await addTagsToKommoLead(lead.id, existingTags, backfilledTags);
    }
    return {
      leadId,
      status: 'ignored',
      reason: 'all_developments_already_synced',
      developments: selectedDevelopments
    };
  }

  console.log(`Lead ${leadId} tiene desarrollos pendientes por sincronizar en Signy: [${pendingDevelopments.join(', ')}]`);

  // 5. Homologar Origen contra catálogo oficial de Signy
  let matchedOrigin = VALID_ORIGINS.find(o => o.toLowerCase() === (origenLead || '').toLowerCase());
  if (!matchedOrigin) {
    const oLower = (origenLead || '').toLowerCase();
    if (oLower.includes('face')) matchedOrigin = 'Facebook';
    else if (oLower.includes('insta')) matchedOrigin = 'Instagram';
    else if (oLower.includes('tik')) matchedOrigin = 'Tiktok';
    else if (oLower.includes('whats')) matchedOrigin = 'Whatsapp';
    else matchedOrigin = 'Página Web';
  }

  // 6. Mapear Asesor asignado
  const asesorSigny = ADVISORS_MAP[lead.responsible_user_id] || ADVISORS_MAP['default'];

  // 7. Sincronizar CADA desarrollo pendiente como un lead individual en Signy
  const syncResults = [];
  const tagsToAdd = [SYNCED_TAG, ...backfilledTags];

  for (const dev of pendingDevelopments) {
    console.log(`Enviando a Signy desarrollo [${dev}] para el lead Kommo ${lead.id}...`);

    const signyPayload = {
      evento: 'crear',
      id_lead_kommo: String(lead.id),
      nombre: contactName,
      telefono: cleanPhone,
      correo: cleanEmail,
      asesor: asesorSigny,
      origen: matchedOrigin,
      desarrollo_interes: dev
    };

    const signyRes = await fetch(SIGNY_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SIGNY_TOKEN}`,
        'X-Client': SIGNY_CLIENT,
        'X-Service': SIGNY_SERVICE,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(signyPayload)
    });

    const signyData = await signyRes.json();
    console.log(`Respuesta de Signy para [${dev}]:`, JSON.stringify(signyData));

    let noteText = '';
    if (signyData.status === 'ok') {
      const idProceso = signyData.info?.datos?.id_proceso || 'N/A';
      const idOp = signyData.info?.datos?.id_operacion || 'N/A';
      const alertas = signyData.info?.datos?.alertas || {};

      const alertList = [];
      if (alertas.desarrollo_interes) alertList.push(`Desarrollo: ${alertas.desarrollo_interes}`);
      if (alertas.asesor) alertList.push(`Asesor: ${alertas.asesor}`);
      if (alertas.origen) alertList.push(`Origen: ${alertas.origen}`);
      if (alertas.nombre_cliente) alertList.push(`Nombre: ${alertas.nombre_cliente}`);

      noteText = `✅ Sincronizado exitosamente con Signy Riscos.\n• Desarrollo: ${dev}\n• ID Prospecto Signy: ${idProceso}\n• Folio Operación: ${idOp}\n• Asesor: ${asesorSigny}\n• Origen: ${matchedOrigin}`;

      if (alertList.length > 0) {
        noteText += `\n⚠️ Alertas de Signy:\n${alertList.map(a => `• ${a}`).join('\n')}`;
      }

      tagsToAdd.push(`Signy: ${dev}`);
      syncResults.push({ dev, status: 'ok', idProceso, idOp, alertas: alertList });
    } else {
      const errorMsg = signyData.info?.mensaje_operacion || signyData.message || 'Error desconocido';
      noteText = `⚠️ Advertencia de Sincronización Signy Riscos (${dev}):\n• Motivo: ${errorMsg}`;

      const taskText = `⚠️ Revisar datos para Signy (${dev}): ${errorMsg}. Por favor actualiza la información del lead.`;
      await createTaskInKommo(lead.id, lead.responsible_user_id, taskText);
      syncResults.push({ dev, status: 'error', error: errorMsg });
    }

    await addNoteToKommoLead(lead.id, noteText);
  }

  // 8. Guardar las etiquetas de los desarrollos sincronizados en Kommo
  await addTagsToKommoLead(lead.id, existingTags, tagsToAdd);

  return {
    leadId: lead.id,
    processedDevelopments: pendingDevelopments,
    results: syncResults
  };
}

/**
 * Crea una tarea automática asignada al asesor responsable en Kommo.
 * BLINDAJE ESTRICTO: Jamás asigna tareas al usuario técnico de soporte (7306169) ni omite el responsable.
 */
async function createTaskInKommo(leadId, responsibleUserId, taskText) {
  try {
    let finalUserId = Number(responsibleUserId);

    // Blindaje: si viene sin responsable o apunta a soporte (7306169), consultar el lead en Kommo
    if (isBlockedOrInvalidUser(finalUserId)) {
      try {
        const res = await fetch(`https://${KOMMO_SUBDOMAIN}.kommo.com/api/v4/leads/${leadId}`, {
          headers: { 'Authorization': `Bearer ${KOMMO_TOKEN}` }
        });
        if (res.ok && res.status !== 204) {
          const freshLead = await res.json();
          if (!isBlockedOrInvalidUser(freshLead.responsible_user_id)) {
            finalUserId = Number(freshLead.responsible_user_id);
          } else {
            const cf = freshLead.custom_fields_values?.find(f => f.field_id === 2445975);
            const rawName = (cf?.values?.[0]?.value || '').trim().toLowerCase();
            if (rawName && ADVISOR_NAME_TO_ID[rawName]) {
              finalUserId = ADVISOR_NAME_TO_ID[rawName];
            }
          }
        }
      } catch (lookupErr) {
        console.warn(`Error consultando responsable real del lead ${leadId}:`, lookupErr);
      }
    }

    // Si aún sigue siendo soporte/inválido, redirigir al administrador de Casas Riscos (nunca a 7306169)
    if (isBlockedOrInvalidUser(finalUserId)) {
      console.warn(`🛡️ BLINDAJE SIGNY: Lead ${leadId} no tenía asesor comercial válido (detectado: ${finalUserId}). Reasignando tarea de alerta al administrador de Casas Riscos (${FALLBACK_ADMIN_USER_ID}).`);
      finalUserId = FALLBACK_ADMIN_USER_ID;
    }

    const tasksUrl = `https://${KOMMO_SUBDOMAIN}.kommo.com/api/v4/tasks`;
    const dueTime = Math.floor(Date.now() / 1000) + (24 * 3600); // Vence en 24 horas

    await fetch(tasksUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${KOMMO_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify([
        {
          responsible_user_id: finalUserId,
          entity_id: leadId,
          entity_type: 'leads',
          text: taskText,
          complete_till: dueTime
        }
      ])
    });
    console.log(`Tarea creada exitosamente en el lead ${leadId} para el usuario ${finalUserId}`);
  } catch (e) {
    console.error('Error creando tarea en Kommo:', e);
  }
}

/**
 * Agrega etiquetas al Lead en Kommo asegurando no duplicar existentes
 */
async function addTagsToKommoLead(leadId, existingTags, newTagNames) {
  try {
    const updatedTags = (existingTags || []).map(t => ({ name: t.name }));
    const tagList = Array.isArray(newTagNames) ? newTagNames : [newTagNames];

    for (const tagName of tagList) {
      if (tagName && !updatedTags.some(t => t.name.toLowerCase() === tagName.toLowerCase())) {
        updatedTags.push({ name: tagName });
      }
    }

    const patchUrl = `https://${KOMMO_SUBDOMAIN}.kommo.com/api/v4/leads/${leadId}`;
    await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${KOMMO_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        _embedded: {
          tags: updatedTags
        }
      })
    });
    console.log(`Etiquetas [${tagList.join(', ')}] añadidas exitosamente al lead ${leadId}`);
  } catch (e) {
    console.error('Error añadiendo etiquetas a Kommo:', e);
  }
}

/**
 * Agrega una nota interna al Lead en Kommo
 */
async function addNoteToKommoLead(leadId, noteText) {
  try {
    const notesUrl = `https://${KOMMO_SUBDOMAIN}.kommo.com/api/v4/leads/${leadId}/notes`;
    await fetch(notesUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${KOMMO_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify([
        {
          note_type: 'common',
          params: {
            text: noteText
          }
        }
      ])
    });
  } catch (e) {
    console.error('Error agregando nota en Kommo:', e);
  }
}
