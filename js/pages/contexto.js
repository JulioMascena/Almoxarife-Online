(function () {
  const { esc, icon } = UI;

  function perfil(root) {
    const { email, nome, admin, empresaIds = [] } = Nuvem.perfil;
    const obras = App.obras.filter((o) => !o.excluindo && !App.empresas.some((e) => o.empresaId === e.id && e.excluindo));
    const nomeResponsavel = obras.find((o) => o.responsavelEmail === email && o.responsavel)?.responsavel;
    const nomeConta = nome || nomeResponsavel || '';
    const papel = admin ? 'Administrador geral'
      : empresaIds.length ? 'Responsável da empresa'
      : obras.some((o) => o.responsavelEmail === email) ? 'Responsável da obra' : 'Usuário da obra';
    const avatar = admin ? 'user' : empresaIds.length ? 'capacete' : 'colher';
    root.innerHTML = `
      <div class="ficha-perfil">
        <section class="perfil-identidade" aria-label="Identificação da conta">
          <span class="perfil-avatar">${icon(avatar)}</span>
          <h3>${esc(nomeConta || 'Minha conta')}</h3>
          <p class="perfil-papel">${papel}</p>
          <dl>
            ${nomeConta ? '' : '<dt>Nome</dt><dd>Não informado</dd>'}
            <dt>E-mail</dt><dd>${esc(email)}</dd>
          </dl>
        </section>
        <div class="perfil-dados">
        <section class="card">
          <h3 class="card__title">Obras relacionadas</h3>
          ${obras.length ? `<ul class="perfil-obras">${obras.map((obra) => {
            const empresa = App.empresas.find((e) => e.id === obra.empresaId)?.nome || obra.empresaNome;
            return `<li>
              <div><strong>${esc(obra.nome)}</strong>${empresa ? `<small>${esc(empresa)}</small>` : ''}</div>
              ${obra.id === Nuvem.obraAtual ? '<span class="badge badge-ok">Obra atual</span>'
                : `<button class="btn btn-outline btn-sm" type="button" data-perfil-obra="${esc(obra.id)}" aria-label="Abrir ${esc(obra.nome)}">Abrir obra</button>`}
            </li>`;
          }).join('')}</ul>` : '<p class="muted">Nenhuma obra vinculada a esta conta.</p>'}
        </section>
        ${App.contaAdmin && !App.previa ? `<section class="card">
          <h3 class="card__title">Visualizar como usuário</h3>
          <p class="muted">Confira as obras, telas e ações disponíveis para um e-mail autorizado.</p>
          <form class="form" data-previa>
            <label class="field"><span>E-mail do usuário</span><input class="input" type="email" name="email" list="usuarios-previa" maxlength="254" required></label>
            <datalist id="usuarios-previa">${emails().map((email) => `<option value="${esc(email)}"></option>`).join('')}</datalist>
            <button class="btn btn-primary" type="submit">Abrir prévia</button>
          </form>
          ${Nuvem.demo ? '' : '<a class="btn btn-outline" href="?demo=1#/perfil">Abrir exemplos de demonstração</a>'}
        </section>` : ''}
        </div>
      </div>`;
    root.querySelectorAll('[data-perfil-obra]').forEach((b) => b.addEventListener('click', () => App.trocarObra(b.dataset.perfilObra, '#/painel')));
    root.querySelector('[data-previa]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      App.mudarPrevia(e.target.elements.email.value.trim().toLowerCase());
    });
  }

  function emails() {
    const sugeridos = [
      ...Nuvem.perfil.adminEmails,
      ...App.empresas.map((e) => e.responsavelEmail),
      ...App.obras.flatMap((o) => [o.responsavelEmail, ...o.usuarios]),
    ];
    return [...new Set(sugeridos.filter(Boolean))].sort();
  }

  function empresa(root, relatorio = false) {
    const atual = App.empresaSelecionada();
    if (!atual) {
      root.innerHTML = UI.empty('Nenhuma empresa disponível.', false, Nuvem.perfil.admin ? '<a class="btn btn-primary" href="#/empresas">Gerenciar empresas</a>' : '');
      return;
    }
    const obras = App.obras.filter((o) => o.empresaId === atual.id && !o.excluindo);
    const filtro = encodeURIComponent(atual.id);
    root.innerHTML = `
      ${App.empresas.length > 1 ? `<div class="toolbar filter-toolbar"><select class="select toolbar-filter" aria-label="Filtrar por empresa" data-empresa>${App.empresas.map((e) => `<option value="${esc(e.id)}" ${e.id === atual.id ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>` : ''}
      ${atual.excluindo ? '<p role="status">Exclusão em andamento.</p>' : `
        <div class="card">
          <h3 class="card__title">Obras da empresa</h3>
          <div class="btn-row">
            <a class="btn btn-primary" href="#/obras?empresa=${filtro}">Gerenciar obras</a>
            <button class="btn btn-outline" type="button" data-gerar aria-controls="relatorio-empresa" aria-expanded="${relatorio}">Gerar relatório</button>
          </div>
        </div>
        <div data-resumo-obras></div>
        <section id="relatorio-empresa" ${relatorio ? '' : 'hidden'}>
          <form class="toolbar filter-toolbar" data-relatorio>
            ${UI.calendario({ inicio: Store.hoje().slice(0, 7) + '-01', fim: Store.hoje(), intervalo: true, obrigatorio: true })}
            <button class="btn btn-primary" type="submit">Atualizar relatório</button>
          </form>
          <div data-resultado aria-live="polite"></div>
        </section>`}`;
    root.querySelector('[data-empresa]')?.addEventListener('change', (e) => {
      location.hash = '#/' + (relatorio ? 'relatorios-empresa' : 'empresa') + '?empresa=' + encodeURIComponent(e.target.value);
    });
    const resumo = root.querySelector('[data-resumo-obras]');
    if (resumo && obras.length) carregarResumo(resumo, obras, filtro);
    const form = root.querySelector('[data-relatorio]');
    if (form) {
      const gerar = () => carregarRelatorio(form, obras, root.querySelector('[data-resultado]'));
      form.addEventListener('submit', (e) => { e.preventDefault(); gerar(); });
      root.querySelector('[data-gerar]').addEventListener('click', (e) => {
        root.querySelector('#relatorio-empresa').hidden = false;
        e.currentTarget.setAttribute('aria-expanded', 'true');
        form.querySelector('[data-abrir-calendario]').focus();
        gerar();
      });
      if (relatorio) gerar();
    }
  }

  async function carregarResumo(root, obras, empresaId) {
    root.innerHTML = '<p role="status">Carregando indicadores das obras…</p>';
    const resultados = await Promise.allSettled(obras.map((obra) => Nuvem.lerResumoObra(obra.id)));
    if (!root.isConnected) return;
    const linhas = obras.map((obra, i) => ({ obra, resumo: resultados[i].status === 'fulfilled' ? resultados[i].value : null }));
    const incompletos = linhas.some((l) => !l.resumo);
    const comZerados = linhas.filter((l) => l.resumo?.zerados > 0).length;
    const comAlertas = linhas.filter((l) => l.resumo && l.resumo.zerados + l.resumo.baixos > 0).length;
    const semResponsavel = obras.filter((o) => !o.responsavelEmail).length;
    const indicador = (rotulo, valor) => `<div><dt class="stat__label">${rotulo}</dt><dd class="stat__value">${valor}</dd></div>`;
    const atalhoEstoque = (id, filtro, qtd) => qtd
      ? `<button type="button" class="btn btn-outline btn-sm" data-obra="${esc(id)}" data-filtro="${filtro}" aria-label="Ver ${qtd} ${filtro === 'zerado' ? 'itens sem estoque' : 'itens no limite ou abaixo'}">Ver ${qtd}</button>`
      : '0';
    root.innerHTML = `
      <dl class="card resumo-indicadores">
        ${indicador('Obras sem estoque de algum item', incompletos ? `${comZerados} confirmada(s)` : comZerados)}
        ${indicador('Obras com alerta de estoque', incompletos ? `${comAlertas} confirmada(s)` : comAlertas)}
        ${indicador('Obras sem responsável', semResponsavel)}
      </dl>
      ${incompletos ? '<p role="status">Alguns indicadores estão indisponíveis. <button type="button" class="btn btn-outline btn-sm" data-repetir>Tentar novamente</button></p>' : ''}
      <div class="card table-wrap">
        <table class="table">
          <caption>Comparação entre obras</caption>
          <thead><tr><th scope="col">Obra</th><th scope="col">Responsável</th><th scope="col">Sem estoque</th><th scope="col">No limite ou abaixo</th><th scope="col">Último lançamento</th></tr></thead>
          <tbody>${linhas.map(({ obra, resumo }) => `<tr>
            <th scope="row"><button type="button" class="btn btn-outline btn-sm" data-obra="${esc(obra.id)}">${esc(obra.nome)}</button></th>
            <td>${obra.responsavelEmail ? esc(obra.responsavelNomeConta || obra.responsavel || obra.responsavelEmail) : App.podeDefinirResponsavel(obra.empresaId)
              ? `<a class="btn btn-outline btn-sm" href="#/obras?empresa=${empresaId}&editar=${encodeURIComponent(obra.id)}">Definir responsável</a>`
              : 'Sem responsável'}</td>
            ${resumo ? `<td>${atalhoEstoque(obra.id, 'zerado', resumo.zerados)}</td><td>${atalhoEstoque(obra.id, 'baixo', resumo.baixos + resumo.zerados)}</td>
              <td>${resumo.ultima ? `${UI.data(resumo.ultima.data)} · ${esc(Store.horaDe(resumo.ultima))}` : 'Sem lançamentos'}</td>` : '<td colspan="3">Indicadores indisponíveis</td>'}
          </tr>`).join('')}</tbody>
        </table>
      </div>`;
    root.querySelectorAll('[data-obra]').forEach((b) => b.addEventListener('click', () => {
      App.trocarObra(b.dataset.obra, b.dataset.filtro ? '#/produtos?filtro=' + b.dataset.filtro : '#/painel');
    }));
    root.querySelector('[data-repetir]')?.addEventListener('click', () => carregarResumo(root, obras, empresaId));
  }

  async function carregarRelatorio(form, obras, resultado) {
    const inicio = form.elements.inicio.value;
    const fim = form.elements.fim.value;
    if (inicio > fim) {
      resultado.textContent = 'A data final deve ser igual ou posterior à inicial.';
      return;
    }
    const botao = form.querySelector('button');
    botao.disabled = true;
    resultado.textContent = 'Carregando movimentações…';
    try {
      const linhas = await Promise.all(obras.map(async (obra) => {
        const movimentos = await Nuvem.lerMovimentos(obra.id, inicio, fim);
        return {
          nome: obra.nome,
          entradas: movimentos.filter((m) => m.tipo === 'entrada' && Store.noPeriodo(m, inicio, fim)).length,
          saidas: movimentos.filter((m) => m.tipo === 'saida' && Store.noPeriodo(m, inicio, fim)).length,
        };
      }));
      if (!linhas.length) {
        resultado.textContent = 'Nenhuma obra ativa nesta empresa.';
        return;
      }
      resultado.innerHTML = `<div class="card table-wrap"><table class="table">
        <caption>Quantidade de lançamentos no período</caption>
        <thead><tr><th scope="col">Obra</th><th scope="col">Entradas</th><th scope="col">Saídas</th></tr></thead>
        <tbody>${linhas.map((l) => `<tr><td>${esc(l.nome)}</td><td>${l.entradas}</td><td>${l.saidas}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Total da empresa</th><td>${linhas.reduce((n, l) => n + l.entradas, 0)}</td><td>${linhas.reduce((n, l) => n + l.saidas, 0)}</td></tr></tfoot>
      </table></div>`;
    } catch (erro) {
      resultado.textContent = 'Não foi possível carregar o relatório. Confira a conexão e tente atualizar.';
    } finally {
      botao.disabled = false;
    }
  }

  window.Pages = window.Pages || {};
  Pages.perfil = { render: perfil };
  Pages.empresa = { render: empresa };
  Pages['relatorios-empresa'] = { render: (root) => empresa(root, true) };
})();
