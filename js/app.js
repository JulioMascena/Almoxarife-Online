/* Casca do app: login, menu lateral, barra superior, rotas por hash e sincronização. */
(function () {
  const { icon, esc } = UI;
  window.Pages = window.Pages || {};

  const ROTAS = [
    { id: 'painel', nome: 'Almoxarifado', icon: 'painel' },
    { id: 'produtos', nome: 'Produtos', icon: 'box' },
    { id: 'categorias', nome: 'Categorias', icon: 'tag' },
    { id: 'locais', nome: 'Locais da Obra', icon: 'building' },
    { id: 'funcionarios', nome: 'Funcionários', icon: 'user' },
    { id: 'historico', nome: 'Histórico', icon: 'clock' },
    { id: 'relatorios', nome: 'Relatórios da obra', icon: 'chart' },
    { id: 'empresas', nome: 'Empresas', icon: 'users' },
    { id: 'obras', nome: 'Obras', icon: 'building' },
  ];
  const PERFIL = { id: 'perfil', nome: 'Perfil', icon: 'user' };
  const VISAO = { id: 'empresa', nome: 'Resumo', icon: 'painel' };
  const REL_EMPRESA = { id: 'relatorios-empresa', nome: 'Resumo', icon: 'chart' };
  const rotasSemObra = ['empresas', 'obras', 'empresa', 'relatorios-empresa', 'perfil'];
  const raiz = () => document.getElementById('app');
  let obras = [];
  let empresas = [];
  const adaptador = window.Nuvem;
  const chaveTema = adaptador.demo ? 'almoxarife:demo:tema' : 'almoxarife:tema';
  const perfisDemo = [
    ['', 'Administrador'],
    ['gestora@demo.exemplo.com', 'Gestora da empresa', 'Mariana Costa'],
    ['responsavel@demo.exemplo.com', 'Responsável da obra', 'Carlos Silva'],
  ];
  let previa = '';

  function prepararPrevia(perfil) {
    previa = perfil.admin ? (new URLSearchParams(location.search).get('visao') || '').trim().toLowerCase() : '';
    window.Nuvem = adaptador;
    if (!previa) return;
    const nome = adaptador.demo ? perfisDemo.find(([email]) => email === previa)?.[2] || '' : '';
    const simulado = { email: previa, nome, admin: perfil.adminEmails.includes(previa), empresaIds: [] };
    const podeEmpresa = (id) => simulado.admin || simulado.empresaIds.includes(id);
    const podeObra = (obra) => !!obra && podeEmpresa(obra.empresaId);
    const podeAcessos = (obra) => !!obra && (podeObra(obra) || obra.responsavelEmail === previa);
    let catalogo;
    let atualizar = () => {};
    const listar = () => (catalogo || []).filter((o) => podeAcessos(o) || o.usuarios.includes(previa));
    window.Nuvem = {
      ...adaptador, perfil: simulado, podeGerenciarEmpresa: podeEmpresa, podeGerenciarObra: podeObra, podeGerenciarAcessos: podeAcessos,
      ouvirEmpresas(fn, erro) {
        adaptador.ouvirEmpresas((lista) => {
          simulado.empresaIds = lista.filter((e) => e.responsavelEmail === previa).map((e) => e.id);
          fn(lista.filter((e) => podeEmpresa(e.id)), false);
          atualizar();
        }, erro);
      },
      ouvirObras(fn, erro) {
        atualizar = () => fn(listar());
        adaptador.ouvirObras((lista) => { catalogo = lista; atualizar(); }, erro);
      },
      lerMovimentos(id, inicio, fim) {
        if (!catalogo?.some((o) => o.id === id && podeObra(o))) return Promise.reject(new Error('Obra fora do escopo da prévia.'));
        return adaptador.lerMovimentos(id, inicio, fim);
      },
      lerResumoObra(id) {
        if (!catalogo?.some((o) => o.id === id && podeObra(o))) return Promise.reject(new Error('Obra fora do escopo da prévia.'));
        return adaptador.lerResumoObra(id);
      },
    };
    for (const acao of ['criarEmpresa', 'salvarEmpresa', 'excluirEmpresa', 'criarObra', 'salvarObra', 'excluirObra', 'alterarAcesso', 'enviar', 'substituirTudo', 'alterarMovimento']) {
      window.Nuvem[acao] = async () => { throw new Error('Gravações bloqueadas na prévia.'); };
    }
  }

  function mudarPrevia(email) {
    if (!adaptador.perfil?.admin || Nuvem.status.pendentes || Nuvem.status.ocupado) {
      UI.toast('Aguarde a sincronização antes de mudar de visão.', { error: true });
      return;
    }
    const url = new URL(location.href);
    if (email) url.searchParams.set('visao', email);
    else url.searchParams.delete('visao');
    if (!adaptador.demo) url.hash = '';
    location.href = url.href;
  }
  const gestor = () => !!(Nuvem.perfil?.admin || Nuvem.perfil?.empresaIds?.length);
  const podeDefinirResponsavel = (id) => empresas.some((e) => e.id === id && e.responsavelEmail === Nuvem.perfil?.email && !e.excluindo);
  const veObras = () => gestor() || obras.some(Nuvem.podeGerenciarAcessos);
  const obraSelecionada = () => obras.find((o) => o.id === Nuvem.obraAtual);
  const nomeEmpresa = (obra) => empresas.find((e) => e.id === obra.empresaId)?.nome || obra.empresaNome;
  const empresaSelecionada = () => {
    const filtro = new URLSearchParams(location.hash.split('?')[1]).get('empresa');
    return empresas.find((e) => e.id === filtro) || empresas.find((e) => e.id === obraSelecionada()?.empresaId) || empresas[0];
  };
  const rotas = () => [
    ...ROTAS.filter((r) => r.id === 'obras' ? veObras() : r.id !== 'empresas' || Nuvem.perfil?.admin),
    ...(gestor() ? [VISAO, REL_EMPRESA] : []), PERFIL,
  ];
  function desenharMenu() {
    const nav = document.querySelector('[data-menu]');
    if (!nav) return;
    const porId = new Map(rotas().map((r) => [r.id, r]));
    const links = (ids) => ids.filter((id) => porId.has(id)).map((id) => link(porId.get(id))).join('');
    const grupo = (nome, ids, empresa = false) => {
      const itens = links(ids);
      return itens ? `<div class="nav-grupo"><span class="nav-grupo__nome"${empresa ? ' data-menu-empresa' : ''}>${esc(nome)}</span>${itens}</div>` : '';
    };
    nav.innerHTML = grupo(empresaSelecionada()?.nome || 'Empresa', gestor() ? ['empresa', 'obras', 'funcionarios'] : [], true)
      + `<div class="nav-grupo"><span class="nav-grupo__nome">${esc(obraSelecionada()?.nome || 'Obra atual')}</span>
        ${links(['painel', 'produtos', 'categorias', 'locais', ...(!gestor() ? ['funcionarios'] : []), 'historico', 'relatorios', ...(!gestor() ? ['obras'] : [])])}
      </div>`
      + grupo('Administração', ['empresas']);
  }
  function bloquearObra(mensagem) {
    carregado = false;
    Nuvem.pararDeOuvir();
    Store.load();
    UI.closeModals();
    const content = document.getElementById('content');
    if (content) content.innerHTML = `<div class="card"><p role="alert">${esc(mensagem)}</p><button class="btn btn-outline" data-recarregar>Atualizar acesso</button></div>`;
    document.querySelector('[data-recarregar]')?.addEventListener('click', () => location.reload());
  }

  function trocarObra(id, rota) {
    if (!obras.some((o) => o.id === id && obraDisponivel(o))) return;
    if (Nuvem.status.pendentes || Nuvem.status.ocupado) {
      UI.toast('Aguarde a sincronização antes de trocar de obra.', { error: true });
      return;
    }
    const url = new URL(location.href);
    url.searchParams.set('obra', id);
    url.hash = rota || url.hash.split('?')[0];
    location.href = url.href;
  }

  function obraDisponivel(obra) {
    return !obra.excluindo && !empresas.some((e) => e.id === obra.empresaId && e.excluindo);
  }

  function atualizarObras(lista) {
    obras = lista;
    if (!previa && gestor()) Nuvem.sincronizarNomesEmpresas?.(empresas, obras);
    if (!previa) Nuvem.sincronizarNomeResponsavel?.(obras);
    desenharMenu();
    const opcoes = document.querySelector('[data-opcoes-obras]');
    if (!opcoes) return;
    const bloqueado = Nuvem.status.pendentes || Nuvem.status.ocupado;
    opcoes.innerHTML = lista.filter(obraDisponivel).map((o) => `
      <li><button type="button" class="obra-picker__opcao" data-trocar-obra="${esc(o.id)}" ${o.id === Nuvem.obraAtual ? 'aria-current="true"' : ''} ${bloqueado ? 'disabled' : ''}>
        <span>${esc(o.nome)}</span>
        ${nomeEmpresa(o) ? `<small>${esc(nomeEmpresa(o))}</small>` : ''}
      </button></li>`).join('');
  }

  function rotaAtual() {
    const h = location.hash.replace(/^#\/?/, '').split('?')[0];
    return rotas().some((r) => r.id === h) ? h : gestor() ? 'empresa' : 'painel';
  }

  /* ---------- Telas antes do sistema ---------- */
  function telaSimples(conteudo) {
    raiz().innerHTML = `<div class="login"><div class="login__card">
      <div class="login__brand"><span class="brand-plate"><img class="brand-logo" src="imgs/plumb_logo_transparente.png" alt="PLUMB" width="168" height="67"></span></div>${conteudo}</div></div>`;
  }
  function telaCarregando(msg) {
    telaSimples(`<div class="login__carregando"><span class="spinner" aria-hidden="true"></span>${esc(msg)}</div>`);
  }

  function mostrarLogin(aviso, criar = false) {
    telaSimples(`
      <h1 class="login__titulo">${criar ? 'Criar minha conta' : 'Entrar'}</h1>
      <p class="login__desc">${criar ? 'Use o mesmo e-mail informado ao administrador. Confirme o e-mail para acessar suas obras.' : 'Entre com seu e-mail e senha pessoal. Você verá as obras liberadas para sua conta.'}</p>
      <form class="form" id="f-login" autocomplete="on">
        <div class="field"><label for="lg-email">E-mail</label><input class="input" id="lg-email" name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
        <div class="field"><label for="lg-senha">Senha</label><input class="input" id="lg-senha" name="senha" type="password" ${criar ? 'minlength="8"' : ''} autocomplete="${criar ? 'new-password' : 'current-password'}" required></div>
        ${criar ? '<div class="field"><label for="lg-senha2">Repita a senha</label><input class="input" id="lg-senha2" name="senha2" type="password" autocomplete="new-password" required></div>' : ''}
        <div class="login__erro" role="alert" data-erro>${esc(aviso || '')}</div>
        <button class="btn btn-primary" type="submit" style="width:100%;min-height:44px">${criar ? 'Criar conta' : 'Entrar'}</button>
      </form>
      <div class="login__links"><button class="btn btn-ghost" data-alternar>${criar ? 'Já tenho uma conta' : 'Primeiro acesso: criar conta'}</button>${!criar ? '<button class="btn btn-ghost" data-recuperar>Esqueci minha senha</button>' : ''}</div>`);
    const form = document.getElementById('f-login');
    const erro = form.querySelector('[data-erro]');
    form.elements.email.focus();
    document.querySelector('[data-alternar]').addEventListener('click', () => mostrarLogin('', !criar));
    document.querySelector('[data-recuperar]')?.addEventListener('click', async (e) => {
      if (!form.elements.email.reportValidity()) return;
      e.currentTarget.disabled = true;
      try { await Nuvem.redefinirSenha(form.elements.email.value); erro.textContent = 'Se houver uma conta para esse e-mail, você receberá as instruções para redefinir sua senha.'; }
      catch (err) { erro.textContent = err.message; }
      finally { e.target.disabled = false; }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]');
      erro.textContent = '';
      if (criar && form.senha.value !== form.senha2.value) { erro.textContent = 'As senhas não são iguais.'; return; }
      btn.disabled = true;
      btn.textContent = 'Aguarde…';
      try {
        if (criar) await Nuvem.criarAcesso(form.elements.email.value, form.senha.value);
        else await Nuvem.entrar(form.elements.email.value, form.senha.value);
        // onAuthStateChanged abre o sistema
      } catch (err) {
        if (form.isConnected) erro.textContent = err.message;
        else UI.toast(err.message, { error: true });
        btn.disabled = false;
        btn.textContent = criar ? 'Criar conta' : 'Entrar';
      }
    });
  }

  function mostrarVerificacao(email) {
    telaSimples(`<h1 class="login__titulo">Confirme seu e-mail</h1><p class="login__desc">Abra o link enviado para <b>${esc(email)}</b>. A confirmação é necessária para liberar o acesso às obras.</p><div class="form"><button class="btn btn-primary" data-confirmado>Já confirmei meu e-mail</button><button class="btn btn-outline" data-reenviar>Enviar novo e-mail de confirmação</button><button class="btn btn-ghost" data-sair-verificacao>Sair</button><p role="status" data-aviso></p></div>`);
    document.querySelector('[data-confirmado]').addEventListener('click', () => location.reload());
    document.querySelector('[data-sair-verificacao]').addEventListener('click', () => Nuvem.sair());
    document.querySelector('[data-reenviar]').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try { await Nuvem.reenviarVerificacao(); document.querySelector('[data-aviso]').textContent = 'Mensagem enviada. Confira também a pasta de spam.'; }
      catch (erro) { document.querySelector('[data-aviso]').textContent = erro.message; }
      finally { e.target.disabled = false; }
    });
  }

  /* ---------- Sistema ---------- */
  function shell() {
    raiz().innerHTML = `
      <div class="app">
        <aside class="sidebar" aria-label="Menu principal">
          <div class="sidebar__brand">
            <a href="#/" class="sidebar__logo"><span class="brand-plate"><img class="brand-logo" src="imgs/plumb_logo_transparente.png" alt="PLUMB" width="168" height="67"></span></a>
          </div>
          <nav data-menu></nav>
          <div class="sidebar__bottom">
            ${link(PERFIL)}
            <button class="nav-link nav-sair" data-sair title="Sair do sistema">${icon('logout')}<span>Sair</span></button>
          </div>
        </aside>
        <div class="backdrop-nav" data-close-nav></div>
        <div class="main-col">
          <header class="topbar">
            <div class="topbar__left">
              <button class="icon-btn menu-btn" data-open-nav aria-label="Abrir menu">${icon('menu')}</button>
              <div class="topbar-contexto">
                <span class="topbar-contexto__empresa" data-contexto-empresa></span>
                <span class="topbar-contexto__divisor" data-contexto-divisor hidden aria-hidden="true">|</span>
                <span class="topbar-contexto__obra" data-contexto-obra hidden></span>
                <details class="obra-picker" data-seletor-obras hidden>
                  <summary title="Trocar obra"><span class="sr-only">Trocar obra: </span><span data-nome-seletor></span><span class="obra-picker__seta" aria-hidden="true"></span></summary>
                  <ul class="obra-picker__opcoes" data-opcoes-obras aria-label="Obras disponíveis"></ul>
                </details>
              </div>
            </div>
            <div class="topbar__right">
              ${Nuvem.demo ? `<select class="select select-visao" data-visao aria-label="Perfil de demonstração">
                ${perfisDemo.map(([email, nome]) => `<option value="${email}" ${email === previa ? 'selected' : ''}>${nome}</option>`).join('')}
                ${previa && !perfisDemo.some(([email]) => email === previa) ? `<option value="${esc(previa)}" selected>${esc(previa)}</option>` : ''}
              </select>` : `<span class="sync" data-sync role="status" aria-live="polite"></span>
                ${adaptador.perfil?.admin && !previa ? '<a class="btn btn-outline btn-sm" href="#/perfil">Visualizar como usuário</a>' : ''}`}
              <button type="button" class="icon-btn" data-alternar-tema></button>
            </div>
          </header>
          <h2 class="sr-only no-print" id="titulo-pagina" data-title></h2>
          ${previa && !Nuvem.demo ? `<div class="previa-bar no-print"><span>Prévia de <strong>${esc(previa)}</strong> · Alterações não são salvas</span><button class="btn btn-outline btn-sm" data-sair-previa>Voltar à visão de admin</button></div>` : ''}
          <main class="content" id="content" aria-labelledby="titulo-pagina"></main>
        </div>
      </div>`;

    document.querySelector('[data-open-nav]').addEventListener('click', () => document.body.classList.add('nav-open'));
    document.querySelector('[data-sair-previa]')?.addEventListener('click', () => mudarPrevia(''));
    document.querySelector('[data-visao]')?.addEventListener('change', (e) => {
      const email = e.target.value;
      if (email) adaptador.prepararExemplosDeVisao();
      mudarPrevia(email);
    });
    document.querySelector('[data-alternar-tema]').addEventListener('click', () => {
      const escuro = document.documentElement.dataset.theme === 'dark';
      localStorage.setItem(chaveTema, escuro ? 'claro' : 'escuro');
      aplicarPreferencias();
    });
    const seletor = document.querySelector('[data-seletor-obras]');
    const opcoes = seletor.querySelector('[data-opcoes-obras]');
    const fecharSeletor = () => { seletor.open = false; };
    seletor.addEventListener('toggle', () => {
      if (!seletor.open) return;
      const inicio = seletor.getBoundingClientRect().left;
      const limite = document.documentElement.clientWidth - opcoes.offsetWidth - 16;
      opcoes.style.left = Math.min(0, limite - inicio) + 'px';
    });
    seletor.addEventListener('click', (e) => {
      const id = e.target.closest('[data-trocar-obra]')?.dataset.trocarObra;
      if (!id) return;
      fecharSeletor();
      if (id !== Nuvem.obraAtual) trocarObra(id);
      else seletor.querySelector('summary').focus();
    });
    seletor.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !seletor.open) return;
      fecharSeletor();
      seletor.querySelector('summary').focus();
    });
    raiz().firstElementChild.addEventListener('click', (e) => { if (!seletor.contains(e.target)) fecharSeletor(); });
    document.querySelector('[data-close-nav]').addEventListener('click', () => document.body.classList.remove('nav-open'));
    document.querySelector('.sidebar').addEventListener('click', (e) => { if (e.target.closest('a')) document.body.classList.remove('nav-open'); });
    desenharMenu();
    document.querySelector('[data-sair]').addEventListener('click', async () => {
      const ok = await UI.confirm({ title: 'Sair do sistema?', message: 'Para entrar novamente neste aparelho será preciso informar seu e-mail e senha.', confirmText: 'Sair' });
      if (ok) {
        const url = new URL(location.href);
        url.searchParams.delete('visao');
        history.replaceState(null, '', url);
        await Nuvem.sair();
      }
    });
    atualizarStatus(Nuvem.status);
  }

  function link(r) {
    const ativo = rotaAtual() === r.id;
    return `<a href="#/${r.id}" class="nav-link${ativo ? ' is-active' : ''}" data-route="${r.id}" ${ativo ? 'aria-current="page"' : ''}>${icon(r.icon)}<span>${esc(r.nome)}</span></a>`;
  }

  function atualizarStatus(st) {
    const content = document.getElementById('content');
    if (content) content.inert = !!st.ocupado;
    document.querySelectorAll('[data-trocar-obra]').forEach((b) => { b.disabled = !!(st.pendentes || st.ocupado); });
    const el = document.querySelector('[data-sync]');
    if (!el) return;
    let cls = 'ok', txt = 'Sincronizado';
    if (st.ultimoErro) { cls = 'erro'; txt = 'Erro ao sincronizar'; }
    else if (!st.online) { cls = 'aviso'; txt = st.pendentes ? 'Sem internet · será enviado depois' : 'Sem internet'; }
    else if (st.pendentes) { cls = 'aviso'; txt = 'Enviando…'; }
    el.className = `sync sync--${cls}`;
    el.innerHTML = `<i></i><span>${esc(txt)}</span>`;
    el.title = st.ultimoErro || (st.online ? 'Todos os aparelhos veem os mesmos dados' : 'Os lançamentos ficam guardados neste aparelho e sobem quando a internet voltar');
  }

  function aplicarPreferencias() {
    const s = Store.state.settings;
    const escuro = (localStorage.getItem(chaveTema) || s.tema) === 'escuro';
    document.documentElement.dataset.theme = escuro ? 'dark' : 'light';
    const botao = document.querySelector('[data-alternar-tema]');
    if (botao) {
      const rotulo = escuro ? 'Ativar tema claro' : 'Ativar tema escuro';
      botao.innerHTML = icon(escuro ? 'sun' : 'moon');
      botao.title = rotulo;
      botao.setAttribute('aria-label', rotulo);
    }
    document.body.classList.toggle('compact', !!s.tabelaCompacta);
  }

  let carregado = false;
  let rotaRenderizada = null;
  function render() {
    const content = document.getElementById('content');
    if (!content || !carregado) return;
    const id = rotaAtual();
    const rota = rotas().find((r) => r.id === id);
    const obra = obraSelecionada();
    const escopoEmpresa = ['empresa', 'relatorios-empresa'].includes(id);
    const selecionada = empresaSelecionada();
    const tituloMenu = document.querySelector('[data-menu-empresa]');
    if (tituloMenu) tituloMenu.textContent = selecionada?.nome || 'Empresa';
    const empresa = escopoEmpresa ? selecionada : null;
    const exibirObra = !!obra && (!empresa || empresa.id === obra.empresaId);
    document.querySelector('[data-contexto-empresa]').textContent = empresa?.nome || (obra ? nomeEmpresa(obra) || 'Empresa da obra' : 'Sem obra selecionada');
    const nomeObra = document.querySelector('[data-contexto-obra]');
    nomeObra.textContent = exibirObra ? obra.nome : '';
    document.querySelector('[data-contexto-divisor]').hidden = !exibirObra;
    const seletor = document.querySelector('[data-seletor-obras]');
    seletor.hidden = !exibirObra || !obras.some((o) => o.id !== obra.id && obraDisponivel(o));
    nomeObra.hidden = !exibirObra || !seletor.hidden;
    seletor.querySelector('[data-nome-seletor]').textContent = nomeObra.textContent;
    if (seletor.hidden) seletor.open = false;
    document.querySelectorAll('.nav-link[data-route]').forEach((a) => {
      const ativo = a.dataset.route === id;
      a.classList.toggle('is-active', ativo);
      if (ativo) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    document.querySelector('[data-title]').textContent = rota.nome;
    document.title = `${rota.nome} · PLUMB`;
    if (!obras.some((o) => o.id === Nuvem.obraAtual) && !rotasSemObra.includes(id)) {
      content.innerHTML = '<div class="card"><h3>Selecione ou cadastre uma obra</h3><p class="muted">Selecione uma obra no topo ou cadastre uma obra na sua empresa.</p><a class="btn btn-primary" href="#/obras">Gerenciar obras</a></div>';
      return;
    }
    if ((obra?.excluindo || empresas.some((e) => e.id === obra?.empresaId && e.excluindo)) && !rotasSemObra.includes(id)) {
      content.innerHTML = '<div class="card"><h3>Exclusão em andamento</h3><p>A obra está bloqueada para alterações. O gestor pode retomar a exclusão em Obras ou Empresas.</p></div>';
      return;
    }
    const scroll = rotaRenderizada === id ? content.scrollTop : 0;
    const page = window.Pages[id];
    content.innerHTML = '<div class="page"><div data-page></div></div>';
    if (page) page.render(content.querySelector('[data-page]'));
    UI.ligarCalendarios(content);
    UI.ligarSeletoresDeFiltro(content);
    UI.ligarCamposHora(content);
    content.scrollTop = scroll;
    rotaRenderizada = id;
    pendente = false;
  }

  /* Mudança vinda de outro aparelho: não redesenha enquanto a pessoa está digitando nesta tela */
  let pendente = false;
  function digitando() {
    const a = document.activeElement;
    const content = document.getElementById('content');
    return !!(a && content && content.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  document.addEventListener('focusout', () => {
    setTimeout(() => { if (pendente && !digitando()) render(); }, 250);
  });


  function abrirSistema() {
    carregado = false;
    Store.load();
    shell();
    aplicarPreferencias();
    document.getElementById('content').innerHTML = `<div class="login__carregando" style="padding:64px 0"><span class="spinner" aria-hidden="true"></span>Carregando os dados da obra…</div>`;
    let iniciouDados = false;
    const receberObras = (lista) => {
      atualizarObras(lista);
      if (!lista.some((o) => o.id === Nuvem.obraAtual)) {
        bloquearObra('Nenhuma obra liberada. Peça ao administrador para liberar acesso para o seu e-mail.');
        iniciouDados = false;
        const proxima = lista.find((o) => !o.excluindo && !empresas.some((e) => e.id === o.empresaId && e.excluindo));
        if (proxima) {
          const url = new URL(location.href);
          url.searchParams.set('obra', proxima.id);
          if (!url.hash) url.hash = gestor() ? '#/empresa' : '#/painel';
          location.href = url.href;
        } else {
          document.getElementById('content').innerHTML = '<div class="card"><h3>Nenhuma obra liberada</h3><p class="muted">Peça ao administrador para liberar o acesso para o seu e-mail.</p></div>';
          carregado = true; render();
        }
        return;
      }
      const atual = lista.find((o) => o.id === Nuvem.obraAtual);
      if (atual.excluindo || empresas.some((e) => e.id === atual.empresaId && e.excluindo)) {
        Nuvem.pararDeOuvir();
        iniciouDados = false;
        carregado = true;
        render();
        return;
      }
      if (iniciouDados) {
        if (carregado && (rotaRenderizada === 'obras' || rotasSemObra.includes(rotaAtual()))) render();
        return;
      }
      iniciouDados = true;
      Nuvem.ouvir((tipo, dados) => {
        if (tipo === 'erro') { bloquearObra(dados); return; }
        if (tipo === 'pronto') { carregado = true; aplicarPreferencias(); render(); return; }
        Store.aplicarRemoto(tipo, dados);
      });
    };
    const erroCatalogo = (e) => bloquearObra('Não foi possível carregar suas empresas e obras. ' + (e.message || ''));
    let iniciouCatalogo = false;
    Nuvem.ouvirEmpresas((lista, mudouEscopo) => {
      empresas = lista;
      atualizarObras(obras);
      if (mudouEscopo) { bloquearObra('Suas permissões de empresa foram alteradas. Atualizando acesso…'); location.reload(); return; }
      if (!iniciouCatalogo) { iniciouCatalogo = true; Nuvem.ouvirObras(receberObras, erroCatalogo); }
      else if (carregado && rotasSemObra.includes(rotaAtual())) render();
    }, erroCatalogo);
  }

  let ligado = false;
  async function iniciar() {
    Store.load();
    aplicarPreferencias();
    telaCarregando('Conectando…');
    if (!ligado) {
      ligado = true;
      Store.onChange((st, origem) => {
        aplicarPreferencias();
        if (!carregado) return;
        if (origem === 'remoto' && digitando()) { pendente = true; return; }
        render();
      });
      window.addEventListener('hashchange', render);
      Nuvem.aoMudarStatus(atualizarStatus);
    }
    try {
      await Nuvem.iniciar();
    } catch (e) {
      telaSimples(`<p class="login__desc">Não foi possível carregar o sistema. Verifique a internet e recarregue a página.</p><button class="btn btn-primary" onclick="location.reload()">Tentar de novo</button>`);
      return;
    }
    adaptador.aoMudarLogin(async (user) => {
      carregado = false;
      obras = [];
      empresas = [];
      Nuvem.pararDeOuvir();
      Nuvem.pararObras();
      Nuvem.pararEmpresas();
      Store.load();
      if (!user) { prepararPrevia({ admin: false }); mostrarLogin(); return; }
      telaCarregando('Conferindo acesso…');
      let perfil = null;
      try { perfil = await Nuvem.conferirAcesso(user); }
      catch (e) { carregado = false; mostrarLogin(e.message || 'Não foi possível verificar seu acesso.'); return; }
      if (perfil.loginAntigo) { await Nuvem.sair(); mostrarLogin('O acesso compartilhado foi substituído. Crie ou entre com sua conta de e-mail pessoal.'); return; }
      if (perfil.verificarEmail) { carregado = false; mostrarVerificacao(perfil.email); return; }
      prepararPrevia(perfil);
      abrirSistema();
    });
  }

  window.App = {
    iniciar, render, trocarObra, empresaSelecionada, mudarPrevia, podeDefinirResponsavel,
    get previa() { return previa; }, get contaAdmin() { return !!adaptador.perfil?.admin; },
    get obras() { return obras; }, get empresas() { return empresas; },
  };
  document.addEventListener('DOMContentLoaded', iniciar);
})();
