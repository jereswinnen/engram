-- Tomo for macOS signs in as a fixed public client, like the recorder does.
-- Kept in step with TOMO_CLIENT_REGISTRATION in scripts/register-oauth-clients.ts,
-- which can also make or repair it by hand.
INSERT INTO "oauth_client" (
	"id", "client_id", "name", "redirect_uris", "token_endpoint_auth_method",
	"grant_types", "response_types", "public", "type", "require_pkce",
	"skip_consent", "scopes", "disabled", "created_at", "updated_at"
) VALUES (
	gen_random_uuid()::text, 'tomo-macos', 'Tomo for macOS',
	ARRAY['be.jeremys.tomo://oauth/callback'], 'none',
	ARRAY['authorization_code', 'refresh_token'], ARRAY['code'], true, 'native', true,
	true,
	ARRAY['recordings:write', 'recordings:delete-own', 'recordings:read', 'transcripts:read', 'offline_access'],
	false, now(), now()
) ON CONFLICT ("client_id") DO NOTHING;
