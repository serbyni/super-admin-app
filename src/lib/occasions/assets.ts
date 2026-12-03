import { publicEnv } from "@/lib/env";

/** Public bucket of the occasion decorations (default files and admin uploads). */
export const OCCASIONS_BUCKET = "occasions";

/** Public URL of a decoration file. */
export function occasionUrl(path: string): string {
  return `${publicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${OCCASIONS_BUCKET}/${path}`;
}
