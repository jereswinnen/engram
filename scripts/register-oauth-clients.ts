import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { oauthClient } from "@/db/schema"
import {
  ENGRAM_MAC_CLIENT_ID,
  ENGRAM_MAC_REDIRECT_URI,
  ENGRAM_MAC_SCOPES,
  TOMO_MAC_CLIENT_ID,
  TOMO_MAC_REDIRECT_URI,
  TOMO_MAC_SCOPES,
} from "@/lib/auth/oauth-config"

const NATIVE_PUBLIC_CLIENT = {
  tokenEndpointAuthMethod: "none",
  grantTypes: ["authorization_code", "refresh_token"] as string[],
  responseTypes: ["code"] as string[],
  public: true,
  type: "native",
  requirePKCE: true,
  skipConsent: true,
}

export const MAC_CLIENT_REGISTRATION = {
  clientId: ENGRAM_MAC_CLIENT_ID,
  name: "Engram for macOS",
  redirectUris: [ENGRAM_MAC_REDIRECT_URI] as string[],
  ...NATIVE_PUBLIC_CLIENT,
  scopes: [...ENGRAM_MAC_SCOPES] as string[],
}

export const TOMO_CLIENT_REGISTRATION = {
  clientId: TOMO_MAC_CLIENT_ID,
  name: "Tomo for macOS",
  redirectUris: [TOMO_MAC_REDIRECT_URI] as string[],
  ...NATIVE_PUBLIC_CLIENT,
  scopes: [...TOMO_MAC_SCOPES] as string[],
}

type Registration = typeof MAC_CLIENT_REGISTRATION

export async function provisionOAuthClient(
  registration: Registration
): Promise<"created" | "updated"> {
  return db.transaction(async (tx) => {
    const existing = await tx.query.oauthClient.findFirst({
      where: eq(oauthClient.clientId, registration.clientId),
    })
    if (existing?.clientSecret) {
      throw new Error(
        `${registration.clientId} exists as a confidential client; refusing to replace it`
      )
    }

    if (!existing) {
      await tx.insert(oauthClient).values({
        id: randomUUID(),
        ...registration,
        disabled: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      return "created"
    }

    await tx
      .update(oauthClient)
      .set({
        ...registration,
        disabled: false,
        updatedAt: new Date(),
      })
      .where(eq(oauthClient.id, existing.id))
    return "updated"
  })
}

export async function provisionOAuthClients(): Promise<
  Record<string, "created" | "updated">
> {
  const results: Record<string, "created" | "updated"> = {}
  for (const registration of [
    MAC_CLIENT_REGISTRATION,
    TOMO_CLIENT_REGISTRATION,
  ]) {
    results[registration.clientId] = await provisionOAuthClient(registration)
  }
  return results
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  for (const [clientId, result] of Object.entries(
    await provisionOAuthClients()
  )) {
    console.info(`${clientId}: ${result}`)
  }
}
