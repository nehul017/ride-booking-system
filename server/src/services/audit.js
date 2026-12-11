import { AuditLog } from '../models/AuditLog.js';

export async function audit(req, action, entity, entityId, meta = {}) {
  await AuditLog.create({
    actor: req.user?.id,
    action,
    entity,
    entityId: entityId ? String(entityId) : undefined,
    meta,
    ip: req.ip,
  });
}
