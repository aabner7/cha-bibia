/* ============================================================
   BOLÃO DA BIBIA
   ------------------------------------------------------------
   1. Confere se os campos foram preenchidos direito.
   2. Salva o palpite no banco de dados (Firestore).
   3. Mostra o palpite na tela, como confirmação.

   Cada pessoa só consegue mandar um palpite: o "nome" do
   documento no banco é o nome da pessoa (sem acento e sem
   espaço). Se alguém tentar mandar de novo com o mesmo nome,
   o banco recusa, porque o palpite já existe e só você pode
   mexer nele.
   ============================================================ */

(function () {
  var formulario = document.getElementById('form-bolao');
  if (!formulario) return;

  var botao     = document.getElementById('botao-enviar');
  var aviso     = document.getElementById('aviso');
  var sucesso   = document.getElementById('bloco-sucesso');
  var encerrado = document.getElementById('bloco-encerrado');
  var saudacao  = document.getElementById('sucesso-nome');
  var resumo    = document.getElementById('resumo-palpite');

  // Primeira e última data que o calendário deixa escolher.
  // Para mudar, edite "bolao" no arquivo js/evento.js.
  var limites = (window.EVENTO && window.EVENTO.bolao) || {};
  if (limites.primeiraData) formulario.nascimento.min = limites.primeiraData;
  if (limites.ultimaData)   formulario.nascimento.max = limites.ultimaData;

  // "A Bibia tem X semanas hoje": conta sozinho a partir de evento.js.
  (function mostrarSemanas() {
    var g = limites.gestacao || (window.EVENTO && window.EVENTO.bolao && window.EVENTO.bolao.gestacao);
    var alvo = document.getElementById('semanas-bibia');
    if (!g || !alvo) return;
    var p = g.data.split('-');
    var base = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    var agora = new Date();
    var hoje = Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate());
    var dias = Math.max(0, Math.floor((hoje - base) / 86400000));
    var semanas = g.semanas + Math.floor(dias / 7);
    alvo.textContent = 'A Bibia tem ' + semanas + ' semanas hoje! 💛';
    alvo.hidden = false;
  })();

  if (!window.firebaseEstaConfigurado()) {
    document.getElementById('aviso-demonstracao').hidden = false;
  }

  // Se a pessoa já confirmou presença neste aparelho, o nome já vem preenchido.
  try {
    var nomeGuardado = localStorage.getItem('beatriz.nome');
    if (nomeGuardado) formulario.nome.value = nomeGuardado;
  } catch (e) { /* alguns navegadores bloqueiam; não faz mal */ }

  /* ---------- Os palpites estão abertos? ---------- */

  // Na área administrativa você pode encerrar os palpites. Quando isso
  // acontece, o formulário some. Se não der para saber, deixamos aberto.
  (async function verificarSeEstaAberto() {
    try {
      var conexao = await window.carregarFirestore();
      if (!conexao) return;
      var fs = conexao.fs;
      var doc = await fs.getDoc(fs.doc(conexao.banco, 'config', 'bolao'));
      if (doc.exists() && doc.data().aberto === false) {
        formulario.hidden = true;
        encerrado.hidden = false;
      }
    } catch (e) { /* sem resposta: segue aberto */ }
  })();

  /* ---------- Ajudantes ---------- */

  function limparEspacos(texto) {
    return String(texto || '').replace(/\s+/g, ' ').trim();
  }

  /* "3,4" e "3.4" viram 3.4. Devolve NaN se não for número. */
  function lerNumero(texto) {
    var limpo = String(texto || '').replace(',', '.').replace(/[^0-9.]/g, '');
    return limpo ? parseFloat(limpo) : NaN;
  }

  /* "2026-12-20" -> "20/12/2026" (sem passar por fuso horário) */
  function dataBR(iso) {
    var p = String(iso).split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function numeroBR(n) {
    return String(n).replace('.', ',');
  }

  /* O nome do documento: sem acento, minúsculo, só letras, números e traço. */
  function chaveDoNome(nome) {
    return nome
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100)
      .replace(/-+$/, '');
  }

  /* ---------- Conferência dos campos ---------- */

  function conferir() {
    var nome = limparEspacos(formulario.nome.value);
    if (nome.length < 3) return { erro: 'Por favor, escreva seu nome e sobrenome.' };
    if (nome.indexOf(' ') === -1) return { erro: 'Por favor, inclua o sobrenome também.' };
    if (nome.length > 80) return { erro: 'Esse nome ficou longo demais. Pode encurtar?' };

    var nascimento = formulario.nascimento.value;      // "2026-12-20"
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) {
      return { erro: 'Escolha a data de nascimento.' };
    }
    if ((limites.primeiraData && nascimento < limites.primeiraData) ||
        (limites.ultimaData && nascimento > limites.ultimaData)) {
      return { erro: 'Escolha uma data entre ' + dataBR(limites.primeiraData) +
                     ' e ' + dataBR(limites.ultimaData) + '.' };
    }

    var hora = formulario.hora.value;                  // "14:30"
    if (!/^\d{2}:\d{2}$/.test(hora)) return { erro: 'Escolha a hora de nascimento.' };

    // Peso em quilos. Se alguém digitar em gramas (3250), a gente entende.
    var peso = lerNumero(formulario.peso.value);
    if (peso >= 100) peso = peso / 1000;
    if (!(peso >= 0.5 && peso <= 8)) {
      return { erro: 'Digite o peso em quilos, por exemplo 3,4.' };
    }
    peso = Math.round(peso * 1000) / 1000;

    var altura = lerNumero(formulario.altura.value);
    if (!(altura >= 30 && altura <= 70)) {
      return { erro: 'Digite o tamanho em centímetros, por exemplo 49.' };
    }
    altura = Math.round(altura * 10) / 10;

    var parecido = (formulario.querySelector('input[name="parecido"]:checked') || {}).value;
    if (parecido !== 'mamae' && parecido !== 'papai') {
      return { erro: 'Escolha se ela vai parecer com a mamãe ou com o papai.' };
    }

    return {
      dados: { nome: nome, nascimento: nascimento, hora: hora, pesoKg: peso, alturaCm: altura,
               parecidoCom: parecido },
    };
  }

  function mostrarAviso(mensagem) {
    aviso.textContent = mensagem;
    aviso.hidden = false;
    aviso.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ---------- Pix da participação ---------- */

  var valorPix = (limites.valorPix) || 15;
  var rotuloValor = document.getElementById('valor-bolao');
  if (rotuloValor && window.formatarReais) rotuloValor.textContent = window.formatarReais(valorPix);

  function mostrarPix() {
    var codigo = window.gerarCodigoPix ? window.gerarCodigoPix(valorPix) : '';
    document.getElementById('bolao-pix-valor').textContent = window.formatarReais(valorPix);
    document.getElementById('bolao-codigo').textContent = codigo || '';

    var area = document.getElementById('bolao-qr');
    area.innerHTML = '';
    var qr = window.desenharQrPix && window.desenharQrPix(codigo, 220);
    if (qr) {
      qr.setAttribute('role', 'img');
      qr.setAttribute('aria-label', 'QR code do Pix no valor de ' + window.formatarReais(valorPix));
      area.appendChild(qr);
    }

    var copiar = document.getElementById('bolao-copiar');
    copiar.onclick = async function () {
      try {
        await navigator.clipboard.writeText(codigo);
      } catch (e) {
        var faixa = document.createRange();
        faixa.selectNodeContents(document.getElementById('bolao-codigo'));
        var selecao = window.getSelection();
        selecao.removeAllRanges();
        selecao.addRange(faixa);
      }
      copiar.textContent = 'Código copiado ✓';
      setTimeout(function () { copiar.textContent = 'Copiar código Pix'; }, 2500);
    };
  }

  /* Anota o Pix do bolão numa coleção só dele (bolaoPix), separada dos
     outros Pix. O nome do documento é o mesmo do palpite. Quem marca
     como "recebido" é você, na aba Bolão do admin. */
  async function registrarPixBolao(chave, nome) {
    try {
      var conexao = await window.carregarFirestore();
      if (!conexao) return;
      var fs = conexao.fs;
      await fs.setDoc(fs.doc(conexao.banco, 'bolaoPix', chave), {
        nome:     nome,
        valor:    valorPix,
        status:   'aguardando',
        criadoEm: fs.serverTimestamp(),
      });
    } catch (e) {
      console.error('Não consegui anotar o Pix do bolão', e);
    }
  }

  /* ---------- Envio ---------- */

  formulario.addEventListener('submit', async function (evento) {
    evento.preventDefault();
    aviso.hidden = true;

    var resultado = conferir();
    if (resultado.erro) {
      mostrarAviso(resultado.erro);
      return;
    }
    var d = resultado.dados;

    botao.disabled = true;
    botao.textContent = 'Enviando...';

    try {
      var conexao = await window.carregarFirestore();

      if (conexao) {
        var fs = conexao.fs;
        await fs.setDoc(fs.doc(conexao.banco, 'palpites', chaveDoNome(d.nome)), {
          nome:       d.nome,
          nascimento: d.nascimento,
          hora:       d.hora,
          pesoKg:     d.pesoKg,
          alturaCm:   d.alturaCm,
          parecidoCom: d.parecidoCom,
          criadoEm:   fs.serverTimestamp(),
        });
      } else {
        // Modo demonstração: espera um instante e finge que salvou.
        await new Promise(function (r) { setTimeout(r, 600); });
      }

      try {
        localStorage.setItem('beatriz.nome', d.nome);
      } catch (e) { /* tudo bem */ }

      saudacao.textContent = d.nome.split(' ')[0];
      resumo.innerHTML = '';
      [
        'Data: ' + dataBR(d.nascimento),
        'Hora: ' + d.hora,
        'Peso: ' + numeroBR(d.pesoKg) + ' kg',
        'Tamanho: ' + numeroBR(d.alturaCm) + ' cm',
        'Vai parecer com: ' + (d.parecidoCom === 'mamae' ? 'a mamãe' : 'o papai'),
      ].forEach(function (texto) {
        var item = document.createElement('li');
        item.textContent = texto;
        resumo.appendChild(item);
      });

      mostrarPix();
      registrarPixBolao(chaveDoNome(d.nome), d.nome);
      formulario.hidden = true;
      sucesso.hidden = false;
      sucesso.scrollIntoView({ block: 'center', behavior: 'smooth' });

    } catch (e) {
      console.error(e);
      botao.disabled = false;
      botao.textContent = 'Enviar meu palpite';
      if (e && e.code === 'permission-denied') {
        mostrarAviso(
          'Não consegui registrar o palpite. Se você já mandou um com este nome, ' +
          'ele já está guardado e não precisa mandar de novo. Se é outra pessoa ' +
          'com o mesmo nome, acrescente mais um sobrenome e tente de novo.'
        );
      } else {
        mostrarAviso(
          'Não consegui salvar agora. Confira sua internet e tente de novo ' +
          'em instantes. Se continuar, nos avise pelo WhatsApp.'
        );
      }
    }
  });
})();
