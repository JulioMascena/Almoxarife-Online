/* Obras de demonstração locais, ativadas somente por ?demo=1. */
(function () {
  const params = new URLSearchParams(location.search);
  if (params.get('demo') !== '1') return;
  const chave = 'almoxarife:demo:obras';
  const chaveEmpresas = 'almoxarife:demo:empresas';
  let obras;
  try { obras = JSON.parse(localStorage.getItem(chave) || 'null'); } catch (e) { obras = null; }
  if (!obras) {
    const teste = Store.gerarExemplo();
    obras = { teste: { id: 'teste', nome: 'Obra teste', endereco: 'Rua das Palmeiras, 120 — endereço fictício', responsavel: 'Carlos Silva', teste: true, dados: teste } };
  }
  const obraAtual = params.get('obra') || 'teste';
  let empresas;
  try { empresas = JSON.parse(localStorage.getItem(chaveEmpresas) || 'null'); } catch (e) { empresas = null; }
  if (!empresas) empresas = { inicial: { id: 'inicial', nome: 'Empresa demonstração', responsavelEmail: 'gestor@exemplo.com', criadoEm: Date.now() } };
  let aoListar = () => {};
  let aoListarEmpresas = () => {};
  const perfil = { admin: true, nome: 'Rafael Lima', email: 'admin@exemplo.com', rotulo: 'Administrador · Demonstração', adminEmails: ['admin@exemplo.com'], empresaIds: [] };
  const podeGerenciarEmpresa = (id) => perfil.admin || perfil.empresaIds.includes(id);
  const podeGerenciarObra = (o) => perfil.admin || (!!o && podeGerenciarEmpresa(o.empresaId));
  const podeGerenciarAcessos = (o) => !!o && (podeGerenciarObra(o) || o.responsavelEmail === perfil.email);
  const listar = () => Object.values(obras).filter((o) => podeGerenciarAcessos(o) || o.usuarios.includes(perfil.email)).map(({ dados, ...meta }) => ({ ...meta, empresaNome: empresas[meta.empresaId]?.nome }));
  const listarEmpresas = () => Object.values(empresas).filter((e) => perfil.admin || e.responsavelEmail === perfil.email);
  const persistir = () => { localStorage.setItem(chave, JSON.stringify(obras)); localStorage.setItem(chaveEmpresas, JSON.stringify(empresas)); };
  Object.values(obras).forEach((o) => { o.usuarios = o.usuarios || []; o.empresaId = o.empresaId || 'inicial'; });
  const atualizarEscopo = () => { perfil.empresaIds = perfil.admin ? [] : listarEmpresas().map((e) => e.id).sort(); };
  function emitirEmpresas() { atualizarEscopo(); aoListarEmpresas(listarEmpresas()); aoListar(listar()); }

  const cenarios = [
    ['obra-previa', 'Residencial Ipê', 'Rua dos Ipês, 120', 'Apto 601', '6', 0],
    ['obra-previa-vila', 'Vila das Acácias', 'Rua das Acácias, 250', 'Apto 702', '7', 1],
    ['obra-previa-parque', 'Parque das Palmeiras', 'Av. das Palmeiras, 780', 'Apto 803', '8', 2],
  ];

  function diferenciarCenarios() {
    let mudou = false;
    for (const [id, , , nome, pavimento, indice] of cenarios) {
      const obra = obras[id];
      if (!obra?.teste || obra.cenarioIdentificado) continue;
      const dados = obra.dados;
      const produto = dados.produtos.filter((p) => p.quantidade >= 1)[indice];
      const funcionario = dados.funcionarios.find((f) => f.ativo !== false);
      if (!produto || !funcionario) continue;
      const localId = Store.uid();
      dados.locais.push({ id: localId, nome, tipo: 'apartamento', pavimento, status: 'em-andamento' });
      produto.quantidade -= 1;
      dados.movimentos.unshift({
        id: Store.uid(), tipo: 'saida', produtoId: produto.id, produtoNome: produto.nome, unidade: produto.unidade,
        quantidade: 1, localId, localNome: nome, funcionarioId: funcionario.id, responsavel: funcionario.nome,
        obs: `Material para o ${nome}`, data: Store.hoje(), hora: Store.horaAgora(), criadoEm: Date.now(),
      });
      obra.cenarioIdentificado = true;
      mudou = true;
    }
    if (mudou) persistir();
  }

  function prepararExemplosDeVisao() {
    const empresaId = 'empresa-previa';
    empresas[empresaId] = { id: empresaId, nome: 'Construtora Horizonte', responsavelEmail: 'gestora@demo.exemplo.com', criadoEm: Date.now() };
    for (const [id, nome, endereco] of cenarios) {
      if (obras[id]) continue;
      const dados = Store.gerarExemplo();
      dados.settings.obraNome = nome;
      obras[id] = { id, empresaId, nome, endereco, teste: true, dados, usuarios: [] };
    }
    for (const id of ['obra-previa', 'obra-previa-vila']) {
      obras[id].responsavel = 'Responsável da obra';
      obras[id].responsavelEmail = 'responsavel@demo.exemplo.com';
      obras[id].responsavelNomeConta = 'Carlos Silva';
    }
    const exemplo = obras['obra-previa'];
    exemplo.usuarios = (exemplo.usuarios || []).filter((email) => email !== 'colaborador@demo.exemplo.com');
    diferenciarCenarios();
    persistir();
  }

  diferenciarCenarios();

  window.Nuvem = {
    demo: true, obraAtual, prepararExemplosDeVisao,
    perfil,
    podeGerenciarEmpresa, podeGerenciarObra, podeGerenciarAcessos,
    ouvirEmpresas: (fn) => { aoListarEmpresas = fn; atualizarEscopo(); fn(listarEmpresas()); },
    pararEmpresas: () => { aoListarEmpresas = () => {}; },
    criarEmpresa: async (dados) => {
      if (!perfil.admin) throw new Error('Somente administradores gerais podem criar empresas.');
      const nome = String(dados.nome || '').trim(), email = String(dados.responsavelEmail || '').trim().toLowerCase();
      if (!nome || nome.length > 100 || !/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) throw new Error('Informe nome e e-mail válidos.');
      const id = Store.uid();
      empresas[id] = { id, nome, responsavelEmail: email, criadoEm: Date.now() };
      persistir(); emitirEmpresas(); return id;
    },
    salvarEmpresa: async (id, dados) => {
      if (!podeGerenciarEmpresa(id)) throw new Error('Você não pode gerenciar esta empresa.');
      const nome = String(dados.nome || '').trim();
      if (!nome || nome.length > 100) throw new Error('Informe um nome válido.');
      if (perfil.admin) {
        const email = String(dados.responsavelEmail || '').trim().toLowerCase();
        if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) throw new Error('Informe um e-mail válido.');
        empresas[id].responsavelEmail = email;
      }
      empresas[id].nome = nome;
      persistir(); emitirEmpresas();
    },
    excluirEmpresa: async (id) => {
      if (!perfil.admin) throw new Error('Somente administradores gerais podem excluir empresas.');
      if (!empresas[id]) throw new Error('Empresa não encontrada.');
      Object.values(obras).filter((o) => o.empresaId === id).forEach((o) => { delete obras[o.id]; });
      delete empresas[id];
      persistir(); emitirEmpresas();
    },
    excluirObra: async (id) => {
      if (!obras[id] || !podeGerenciarObra(obras[id])) throw new Error('Você não pode excluir esta obra.');
      delete obras[id];
      persistir(); aoListar(listar());
    },
    status: { online: true, pendentes: false, ultimoErro: '' },
    iniciar: async () => {},
    aoMudarLogin: (fn) => fn({ uid: 'demonstracao' }),
    conferirAcesso: async () => { atualizarEscopo(); return perfil; },
    ouvirObras: (fn) => { aoListar = fn; fn(listar()); },
    pararObras: () => { aoListar = () => {}; },
    ouvir: async (fn) => {
      if (window.App?.previa) {
        const { settings, ...dados } = JSON.parse(JSON.stringify(obras[obraAtual].dados));
        Object.keys(dados).forEach((tipo) => Store.aplicarRemoto(tipo, dados[tipo]));
        Store.aplicarRemoto('config', settings);
      } else await Store.substituirTudo(obras[obraAtual].dados);
      fn('pronto');
    },
    lerMovimentos: async (id) => obras[id].dados.movimentos,
    lerResumoObra: async (id) => {
      const { produtos, settings, movimentos } = obras[id].dados;
      return { ...Store.resumirEstoque(produtos, settings.estoqueMinimoPadrao ?? 5), ultima: Store.ultimaMovimentacao(movimentos) };
    },
    enviar: async () => {
      obras[obraAtual].dados = Store.state;
      obras[obraAtual].nome = Store.state.settings.obraNome;
      persistir();
      aoListar(listar());
    },
    substituirTudo: async (anterior, novo) => {
      obras[obraAtual].dados = novo;
      obras[obraAtual].nome = novo.settings.obraNome;
      persistir();
      aoListar(listar());
    },
    criarObra: async (dados, teste = false) => {
      if ((teste && !perfil.admin) || !podeGerenciarEmpresa(dados.empresaId) || !empresas[dados.empresaId]) throw new Error('Você não pode criar obras nesta empresa.');
      if (dados.responsavelEmail && empresas[dados.empresaId].responsavelEmail !== perfil.email) throw new Error('Somente o responsável da empresa pode definir o responsável da obra.');
      const nome = String(dados.nome || '').trim();
      if (!nome || nome.length > 100) throw new Error('Informe um nome com até 100 caracteres.');
      const id = teste ? 'teste' : Store.uid();
      if (obras[id]) throw new Error('A Obra teste já existe.');
      const novo = teste ? Store.gerarExemplo() : { version: 3, settings: { estoqueMinimoPadrao: 5 }, categorias: [], produtos: [], locais: [], funcionarios: [], movimentos: [] };
      novo.settings.obraNome = nome;
      obras[id] = { ...dados, nome, id, teste, dados: novo, usuarios: [] };
      persistir();
      aoListar(listar());
      return id;
    },
    salvarObra: async (id, dados) => {
      if (!podeGerenciarObra(obras[id])) throw new Error('Você não pode gerenciar esta obra.');
      if (dados.responsavelEmail !== undefined && empresas[obras[id].empresaId]?.responsavelEmail !== perfil.email) throw new Error('Somente o responsável da empresa pode alterar o responsável da obra.');
      if (dados.empresaId && dados.empresaId !== obras[id].empresaId) throw new Error('A empresa da obra não pode ser alterada nesta tela.');
      const nome = String(dados.nome || '').trim();
      if (!nome || nome.length > 100) throw new Error('Informe um nome com até 100 caracteres.');
      if (dados.responsavelEmail !== undefined && dados.responsavelEmail !== obras[id].responsavelEmail) obras[id].responsavelNomeConta = null;
      Object.assign(obras[id], dados, { nome });
      obras[id].dados.settings.obraNome = nome;
      persistir();
      aoListar(listar());
    },
    pararDeOuvir: () => {},
    alterarAcesso: async (id, email, permitir) => {
      if (!podeGerenciarAcessos(obras[id])) throw new Error('Você não pode gerenciar acessos desta obra.');
      const valor = String(email || '').trim().toLowerCase();
      if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(valor)) throw new Error('Informe um e-mail válido.');
      const emails = new Set(obras[id].usuarios);
      if (permitir) emails.add(valor); else emails.delete(valor);
      obras[id].usuarios = [...emails];
      persistir();
      aoListar(listar());
      return [...emails];
    },
    aoMudarStatus: () => {},
    sair: async () => {
      const url = new URL(location.href);
      url.searchParams.delete('demo');
      url.searchParams.delete('obra');
      location.href = url.href;
    },
  };
})();
