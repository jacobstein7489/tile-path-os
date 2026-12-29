/* no database on the test page: every question comes back empty */
const q: any = new Proxy(function () {}, { get: (_t, k) => (k === 'then' ? (ok: any) => ok({ data: null, error: null }) : () => q), apply: () => q })
export const supabase: any = { from: () => q, rpc: () => q, channel: () => ({ on() { return this }, subscribe() { return this }, unsubscribe() {} }), removeChannel() {}, functions: { invoke: async () => ({ data: null, error: null }) }, storage: { from: () => ({ upload: async () => ({ data: null, error: null }), createSignedUrl: async () => ({ data: null, error: null }), remove: async () => ({}) }) }, auth: { getSession: async () => ({ data: { session: null }, error: null }), getUser: async () => ({ data: { user: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}) } }
export const supabaseAdmin: any = supabase
export const requireSupabaseAuth: any = {}
export const lovable: any = { auth: { signInWithOAuth: async () => ({}) } }
export default supabase
