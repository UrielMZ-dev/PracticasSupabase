/** Provides validated, asynchronous access to the configured Supabase project. */
export class SupabaseService {
  /** Creates the client only when public project credentials are present. */
  constructor(config) {
    const url = config?.supabaseUrl?.trim();
    const key = config?.supabaseAnonKey?.trim();
    const invalid = (value, placeholder) => !value || value.includes(placeholder);
    this.client = null;
    this.configurationError = '';
    if (invalid(url, 'PEGA_AQUI')) this.configurationError = 'Falta configurar SUPABASE_URL en el archivo .env.';
    else if (invalid(key, 'PEGA_AQUI')) this.configurationError = 'Falta configurar SUPABASE_ANON_KEY en el archivo .env.';
    else {
      try {
        if (!window.supabase?.createClient) throw new Error('No se cargó el bundle local de Supabase. Ejecuta npm install y reinicia la aplicación.');
        this.client = window.supabase.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      }
      catch (error) { this.configurationError = `No se pudo inicializar Supabase: ${error.message}`; }
    }
  }

  /** Queries a table and throws an actionable error when Supabase rejects it. */
  async query(table, columns = '*', options = {}) {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      return await this.withTimeout(async () => {
        const pageSize = 1000;
        const results = [];
        for (let offset = 0; ; offset += pageSize) {
          let request = this.client.from(table).select(columns);
          if (options.gte) request = request.gte('fecha_venta', options.gte);
          if (options.lt) request = request.lt('fecha_venta', options.lt);
          const { data, error } = await request.range(offset, offset + pageSize - 1);
          if (error) throw this.explainError(error);
          results.push(...(data || []));
          if (!data || data.length < pageSize) break;
        }
        return results;
      }, 6000, `La consulta a la tabla "${table}" tardó más de 6 segundos.`);
    } catch (error) { throw this.explainError(error); }
  }

  /** Rejects stalled network or database work after the allowed duration. */
  async withTimeout(operation, timeoutMs, message) {
    let timer;
    try {
      return await Promise.race([
        operation(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), timeoutMs); })
      ]);
    } finally { clearTimeout(timer); }
  }

  /** Loads all dashboard datasets concurrently and reports the failing source. */
  async loadAll() {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      const [clients, products, sales] = await Promise.all([
        this.query('clientes', 'id_cliente,nombre,correo,telefono,fecha_registro'),
        this.query('productos', 'id_producto,nombre,categoria,precio,existencia'),
        this.query('ventas', 'id_venta,fecha_venta,cantidad,total,cliente:clientes(nombre),producto:productos(nombre)')
      ]);
      return { clients, products, sales };
    } catch (error) { throw this.explainError(error); }
  }

  /** Converts network, permission and relation failures to readable Spanish. */
  explainError(error) {
    const message = error?.message || String(error);
    if (/tardó más de 6 segundos/i.test(message)) return new Error(`${message} No se pudo conectar con Supabase. Verifica tu conexión a internet o las credenciales.`);
    if (/Invalid URL|Invalid supabaseUrl|must be a valid HTTP or HTTPS URL/i.test(message)) return new Error(`La URL de Supabase no es válida. Verifica SUPABASE_URL en el archivo .env. Detalle: ${message}`);
    if (/Failed to fetch|NetworkError|fetch failed|ERR_INTERNET_DISCONNECTED|ENOTFOUND|ECONNREFUSED/i.test(message)) return new Error(`No se pudo conectar con Supabase. Verifica tu conexión a internet o las credenciales. Detalle: ${message}`);
    if (/permission|denied|row-level security|RLS|42501/i.test(`${message} ${error?.code || ''}`)) return new Error(`Supabase rechazó el acceso. Revisa las políticas RLS para la clave anon. Detalle: ${message}`);
    if (/foreign key relationship|relationship .* not found|PGRST200|PGRST201/i.test(`${message} ${error?.code || ''}`)) return new Error(`No se encontró la relación de claves foráneas de ventas. Verifica las FK id_cliente/id_producto y el esquema indicado. Detalle: ${message}`);
    return new Error(`Error al consultar Supabase: ${message}`);
  }
}
