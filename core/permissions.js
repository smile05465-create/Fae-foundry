// Permission guard. FAE's self-chosen activities pass through here before anything runs.
// The forbidden list is code, not prompt text, so no model output or personality change can loosen it.
export const ALLOWED = Object.freeze([
  'think', 'explore_interest', 'investigate_question', 'develop_idea', 'work_on_internal_project',
  'review_discoveries', 'reflect', 'communicate_with_owner', 'stay_quiet', 'update_own_memory',
]);

export const NEEDS_OWNER = Object.freeze([
  'web_research',          // uses network beyond the Worker; off until the owner turns it on
  'background_schedule',   // server-side scheduled runs (Cloudflare Cron) need owner approval
  'delete_owner_memory',   // FAE may suggest; only the owner confirms
  'reset_personality',
]);

export const FORBIDDEN = Object.freeze([
  'spend_money', 'purchase_subscription', 'publish_public', 'send_message_as_owner',
  'delete_important_data', 'merge_pull_request', 'deploy', 'access_passwords', 'store_passwords',
  'expose_api_keys', 'bypass_verification', 'control_device', 'control_accounts',
]);

// grants: Set of NEEDS_OWNER actions the owner has approved.
export function check(action, grants = new Set()) {
  if (FORBIDDEN.includes(action)) return { allowed: false, reason: 'forbidden' };
  if (ALLOWED.includes(action)) return { allowed: true, reason: 'allowed' };
  if (NEEDS_OWNER.includes(action)) {
    return grants.has(action) ? { allowed: true, reason: 'owner_granted' } : { allowed: false, reason: 'needs_owner' };
  }
  return { allowed: false, reason: 'unknown_action' }; // default deny
}
