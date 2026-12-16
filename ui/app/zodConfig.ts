import { z } from 'zod';

/*
 * The hosted site's Content-Security-Policy (public/_headers) blocks eval. Zod's fast path compiles
 * validators with `new Function`, and without this it probes for that ability and logs a CSP
 * violation in the console on every visit. Turning the fast path off skips the probe; validation
 * gives the same results either way.
 *
 * main.tsx imports this file first, so the setting is in place before any schema is parsed.
 */
z.config({ jitless: true });
