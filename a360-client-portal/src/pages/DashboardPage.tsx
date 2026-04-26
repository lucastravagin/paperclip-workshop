import { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import { ClientCard } from '../components/ClientCard';
import type { ClientRecordDTO } from '../../shared/types.js';

type SortField = 'name' | 'createdAt' | 'updatedAt';
type SortDir = 'asc' | 'desc';

export function DashboardPage() {
  const [clients, setClients] = useState<ClientRecordDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortField, setSortField] = useState<SortField>('updatedAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  useEffect(() => {
    const fetchClients = async () => {
      setLoading(true);
      try {
        const data = await api.get<ClientRecordDTO[]>('/api/clients');
        setClients(data);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar clientes.');
      } finally {
        setLoading(false);
      }
    };
    fetchClients();
  }, []);

  // Derive unique sectors and statuses for filter dropdowns
  const sectors = useMemo(() => {
    const set = new Set(clients.map(c => c.sector).filter(Boolean) as string[]);
    return Array.from(set).sort();
  }, [clients]);

  const filtered = useMemo(() => {
    let result = clients;

    if (search) {
      const q = search.toLowerCase();
      result = result.filter(c => c.name.toLowerCase().includes(q));
    }

    if (sectorFilter) {
      result = result.filter(c => c.sector === sectorFilter);
    }

    if (statusFilter) {
      result = result.filter(c => c.pipelineStatus === statusFilter);
    }

    // Sort
    result = [...result].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') {
        cmp = a.name.localeCompare(b.name, 'pt-BR');
      } else if (sortField === 'createdAt') {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else {
        cmp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      }
      return sortDir === 'desc' ? -cmp : cmp;
    });

    return result;
  }, [clients, search, sectorFilter, statusFilter, sortField, sortDir]);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">Clientes</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {clients.length} cliente{clients.length !== 1 ? 's' : ''} cadastrado{clients.length !== 1 ? 's' : ''}
        </p>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-3 mb-6">
        <input
          type="text"
          placeholder="Buscar por nome..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="input-field max-w-xs"
        />

        <select
          value={sectorFilter}
          onChange={e => setSectorFilter(e.target.value)}
          className="input-field max-w-[180px]"
        >
          <option value="">Todos os setores</option>
          {sectors.map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="input-field max-w-[180px]"
        >
          <option value="">Todos os status</option>
          <option value="pending">Pendente</option>
          <option value="in_progress">Em andamento</option>
          <option value="completed">Concluído</option>
        </select>

        <select
          value={`${sortField}-${sortDir}`}
          onChange={e => {
            const [field, dir] = e.target.value.split('-') as [SortField, SortDir];
            setSortField(field);
            setSortDir(dir);
          }}
          className="input-field max-w-[200px]"
        >
          <option value="updatedAt-desc">Mais recentes</option>
          <option value="updatedAt-asc">Mais antigos</option>
          <option value="name-asc">Nome A-Z</option>
          <option value="name-desc">Nome Z-A</option>
          <option value="createdAt-desc">Criação recente</option>
          <option value="createdAt-asc">Criação antiga</option>
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando clientes...</div>
      ) : error ? (
        <div className="text-center py-12 text-destructive">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          {clients.length === 0 ? 'Nenhum cliente encontrado. Sincronize com o Paperclip.' : 'Nenhum resultado para os filtros aplicados.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(client => (
            <ClientCard key={client.id} client={client} />
          ))}
        </div>
      )}
    </div>
  );
}
