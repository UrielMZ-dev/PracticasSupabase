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
          if (options.orderBy) request = request.order(options.orderBy, { ascending: options.ascending ?? true });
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
        this.query('clientes', 'id_cliente,nombre,correo,telefono,fecha_registro', { orderBy: 'fecha_registro', ascending: false }),
        this.query('productos', 'id_producto,nombre,categoria,precio,existencia', { orderBy: 'nombre', ascending: true }),
        this.query('ventas', 'id_venta,fecha_venta,cantidad,total,cliente:clientes(nombre),producto:productos(nombre)', { orderBy: 'fecha_venta', ascending: false })
      ]);
      return { clients, products, sales };
    } catch (error) { throw this.explainError(error); }
  }

  // ==================== CRUD CLIENTES ====================

  async createClient({ nombre, correo, telefono }) {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      const { data, error } = await this.client
        .from('clientes')
        .insert([{ nombre, correo, telefono: telefono || null }])
        .select()
        .single();
      if (error) throw error;
      return data;
    } catch (error) { throw this.explainError(error); }
  }

  async updateClient(id_cliente, { nombre, correo, telefono }) {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      const { data, error } = await this.client
        .from('clientes')
        .update({ nombre, correo, telefono: telefono || null })
        .eq('id_cliente', id_cliente)
        .select()
        .single();
      if (error) throw error;
      return data;
    } catch (error) { throw this.explainError(error); }
  }

  async deleteClient(id_cliente) {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      const { error } = await this.client
        .from('clientes')
        .delete()
        .eq('id_cliente', id_cliente);
      if (error) throw error;
    } catch (error) { throw this.explainError(error); }
  }

  // ==================== CRUD PRODUCTOS ====================

  async createProduct({ nombre, categoria, precio, existencia }) {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      const { data, error } = await this.client
        .from('productos')
        .insert([{ nombre, categoria, precio, existencia }])
        .select()
        .single();
      if (error) throw error;
      return data;
    } catch (error) { throw this.explainError(error); }
  }

  async updateProduct(id_producto, { nombre, categoria, precio, existencia }) {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      const { data, error } = await this.client
        .from('productos')
        .update({ nombre, categoria, precio, existencia })
        .eq('id_producto', id_producto)
        .select()
        .single();
      if (error) throw error;
      return data;
    } catch (error) { throw this.explainError(error); }
  }

  async deleteProduct(id_producto) {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      const { error } = await this.client
        .from('productos')
        .delete()
        .eq('id_producto', id_producto);
      if (error) throw error;
    } catch (error) { throw this.explainError(error); }
  }

  // ==================== PROCEDIMIENTO ALMACENADO VENTAS ====================

  async registerSaleRPC({ id_cliente, id_producto, cantidad }) {
    try {
      if (this.configurationError) throw new Error(this.configurationError);
      const { data, error } = await this.client.rpc('registrar_venta_rpc', {
        p_id_cliente: id_cliente,
        p_id_producto: id_producto,
        p_cantidad: cantidad
      });
      if (error) throw error;
      return data;
    } catch (error) { throw this.explainError(error); }
  }

  /** Converts network, permission and relation failures to readable Spanish. */
  explainError(error) {
    const message = error?.message || String(error);
    const code = error?.code || '';
    if (code === '23503' || /foreign key constraint|violates foreign key/i.test(message)) {
      return new Error('No se puede eliminar este registro porque tiene ventas asociadas (restricción de integridad referencial).');
    }
    if (code === '23505' || /duplicate key/i.test(message)) {
      return new Error('Ya existe un registro con esos mismos datos únicos en la base de datos.');
    }
    if (code === '23514' || /check constraint/i.test(message)) {
      return new Error('Los datos ingresados incumplen una restricción de validación en la base de datos.');
    }
    if (code === 'P0001') {
      return new Error(message);
    }
    if (/tardó más de 6 segundos/i.test(message)) return new Error(`${message} No se pudo conectar con Supabase. Verifica tu conexión a internet o las credenciales.`);
    if (/Invalid URL|Invalid supabaseUrl|must be a valid HTTP or HTTPS URL/i.test(message)) return new Error(`La URL de Supabase no es válida. Verifica SUPABASE_URL en el archivo .env. Detalle: ${message}`);
    if (/Failed to fetch|NetworkError|fetch failed|ERR_INTERNET_DISCONNECTED|ENOTFOUND|ECONNREFUSED/i.test(message)) return new Error(`No se pudo conectar con Supabase. Verifica tu conexión a internet o las credenciales. Detalle: ${message}`);
    if (/permission|denied|row-level security|RLS|42501/i.test(`${message} ${code}`)) return new Error(`Supabase rechazó el acceso. Revisa las políticas RLS para la clave anon. Detalle: ${message}`);
    if (/foreign key relationship|relationship .* not found|PGRST200|PGRST201/i.test(`${message} ${code}`)) return new Error(`No se encontró la relación de claves foráneas de ventas. Verifica las FK id_cliente/id_producto y el esquema indicado. Detalle: ${message}`);
    return new Error(`Error en operación con Supabase: ${message}`);
  }
}