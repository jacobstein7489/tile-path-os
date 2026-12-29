/* a server function on the test page: it answers "no server here" */
export const createServerFn = () => { const f: any = async () => ({ ok: false, why: 'preview' }); const c: any = { middleware: () => c, validator: () => c, inputValidator: () => c, handler: () => f }; return c }
export const createMiddleware = () => { const c: any = { server: () => c, client: () => c, middleware: () => c, validator: () => c }; return c }
export const useServerFn = (f: any) => f
export const createStart = (f: any) => f
