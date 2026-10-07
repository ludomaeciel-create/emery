// Emery's words in five languages: English, French, Spanish, Portuguese, Arabic.
//
// "auto" follows the language Windows reports to the webview; Settings can pin
// one. Every string the island and the settings window show goes through t().
// A missing translation falls back to English, never to a blank.

export type Lang = "en" | "fr" | "es" | "pt" | "ar";
export const LANGS: Lang[] = ["en", "fr", "es", "pt", "ar"];

/** Each language named in itself, for the picker. */
export const LANG_NAMES: Record<Lang, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  pt: "Português",
  ar: "العربية",
};

/** English names, for telling the chat model which language to answer in. */
const PROMPT_NAMES: Record<Lang, string> = {
  en: "English",
  fr: "French",
  es: "Spanish",
  pt: "Portuguese",
  ar: "Arabic",
};

type Row = [en: string, fr: string, es: string, pt: string, ar: string];

const T: Record<string, Row> = {
  // ── Island header ───────────────────────────────────────────────────────────
  "tab.overview": ["Overview", "Vue d'ensemble", "Resumen", "Visão geral", "نظرة عامة"],
  "tab.ask": ["Ask", "Demander", "Preguntar", "Perguntar", "اسأل"],
  "tab.drop": ["Drop", "Déposer", "Soltar", "Soltar", "إفلات"],
  "look.title": ["Look at my screen", "Regarde mon écran", "Mira mi pantalla", "Olhe minha tela", "انظر إلى شاشتي"],
  "look.short": ["Look", "Voir", "Mirar", "Ver", "انظر"],
  "settings": ["Settings", "Réglages", "Ajustes", "Configurações", "الإعدادات"],
  "mute": ["Mute", "Couper le son", "Silenciar", "Silenciar", "كتم الصوت"],
  "open": ["Open", "Ouvrir", "Abrir", "Abrir", "فتح"],

  // ── Island views ────────────────────────────────────────────────────────────
  "empty.title": ["Nothing running right now.", "Rien ne tourne pour l'instant.", "Nada en marcha ahora mismo.", "Nada em execução agora.", "لا شيء يعمل الآن."],
  "empty.sub": ["Stuck on an error? I can look at your screen.", "Bloqué sur une erreur ? Je peux regarder ton écran.", "¿Atascado con un error? Puedo mirar tu pantalla.", "Travado num erro? Posso olhar sua tela.", "عالق في خطأ؟ يمكنني النظر إلى شاشتك."],
  "btn.ask": ["Ask Emery", "Demander à Emery", "Preguntar a Emery", "Perguntar ao Emery", "اسأل Emery"],
  "approval.who": ["needs permission", "demande la permission", "pide permiso", "pede permissão", "يحتاج إذنًا"],
  "btn.deny": ["Deny", "Refuser", "Denegar", "Negar", "رفض"],
  "btn.allow": ["Allow", "Autoriser", "Permitir", "Permitir", "سماح"],
  "question.who": ["{agent} is asking a question", "{agent} pose une question", "{agent} hace una pregunta", "{agent} está fazendo uma pergunta", "{agent} يطرح سؤالًا"],
  "question.default": ["The agent needs an answer.", "L'agent attend une réponse.", "El agente necesita una respuesta.", "O agente precisa de uma resposta.", "الوكيل يحتاج إلى إجابة."],
  "question.sub": ["Answer in your terminal — Emery can't reply for you yet.", "Réponds dans ton terminal — Emery ne peut pas encore répondre à ta place.", "Responde en tu terminal: Emery aún no puede responder por ti.", "Responda no seu terminal — o Emery ainda não pode responder por você.", "أجب في الطرفية — لا يستطيع Emery الرد نيابةً عنك بعد."],
  "error.workflow": ["Workflow stopped.", "Workflow arrêté.", "Flujo detenido.", "Fluxo parado.", "توقف سير العمل."],
  "error.session": ["Session stopped on an error.", "La session s'est arrêtée sur une erreur.", "La sesión se detuvo por un error.", "A sessão parou por um erro.", "توقفت الجلسة بسبب خطأ."],
  "error.nodetail": ["No detail available.", "Aucun détail disponible.", "No hay detalles.", "Nenhum detalhe disponível.", "لا توجد تفاصيل."],
  "btn.retry": ["Retry", "Réessayer", "Reintentar", "Tentar de novo", "إعادة المحاولة"],
  "btn.openN8n": ["Open in n8n", "Ouvrir dans n8n", "Abrir en n8n", "Abrir no n8n", "فتح في n8n"],
  "finished.who": ["{agent} finished", "{agent} a terminé", "{agent} terminó", "{agent} terminou", "انتهى {agent}"],
  "finished.default": ["Session finished", "Session terminée", "Sesión terminada", "Sessão concluída", "انتهت الجلسة"],
  "btn.openTerminal": ["Open terminal", "Ouvrir le terminal", "Abrir terminal", "Abrir terminal", "فتح الطرفية"],
  "btn.ok": ["OK", "OK", "OK", "OK", "حسنًا"],
  "btn.cancel": ["Cancel", "Annuler", "Cancelar", "Cancelar", "إلغاء"],
  "confused.title": ["Too many hits at once.", "Trop de coups d'un coup.", "Demasiados golpes a la vez.", "Muitos toques de uma vez.", "ضربات كثيرة دفعة واحدة."],
  "confused.sub": ["Give me a sec — back to work in three seconds.", "Une seconde — je reprends dans trois secondes.", "Dame un segundo: vuelvo en tres segundos.", "Um segundo — volto em três segundos.", "لحظة — أعود للعمل بعد ثلاث ثوانٍ."],
  "sv.sound": ["Sound", "Son", "Sonido", "Som", "الصوت"],
  "sv.autoclose": ["Auto-close · {s}s", "Fermeture auto · {s}s", "Cierre automático · {s}s", "Fechar sozinho · {s}s", "إغلاق تلقائي · {s}ث"],
  "sv.more": ["Settings…", "Réglages…", "Ajustes…", "Configurações…", "الإعدادات…"],
  "mail.none": ["Sending by email isn't in this version.", "L'envoi par e-mail n'est pas dans cette version.", "El envío por correo no está en esta versión.", "O envio por e-mail não está nesta versão.", "الإرسال بالبريد غير متوفر في هذا الإصدار."],
  "thinking": ["Emery is thinking…", "Emery réfléchit…", "Emery está pensando…", "Emery está pensando…", "Emery يفكر…"],
  "result": ["Result", "Résultat", "Resultado", "Resultado", "النتيجة"],
  "drop.title": ["Drop your files here", "Dépose tes fichiers ici", "Suelta tus archivos aquí", "Solte seus arquivos aqui", "أفلت ملفاتك هنا"],
  "drop.tags": ["PDF,Images,Code,Docs", "PDF,Images,Code,Docs", "PDF,Imágenes,Código,Docs", "PDF,Imagens,Código,Docs", "PDF,صور,كود,مستندات"],
  "drop.choose": ["or click here to choose a file", "ou clique ici pour choisir un fichier", "o haz clic aquí para elegir un archivo", "ou clique aqui para escolher um arquivo", "أو انقر هنا لاختيار ملف"],
  "drop.uploading": ["Uploading {name}", "Envoi de {name}", "Subiendo {name}", "Enviando {name}", "جارٍ رفع {name}"],
  "drop.ready": ["{name} is ready.", "{name} est prêt.", "{name} está listo.", "{name} está pronto.", "{name} جاهز."],
  "choose.sub": ["What do you want to do with it?", "Qu'est-ce que tu veux en faire ?", "¿Qué quieres hacer con él?", "O que você quer fazer com ele?", "ماذا تريد أن تفعل به؟"],
  "choose.ask": ["Ask a question", "Poser une question", "Hacer una pregunta", "Fazer uma pergunta", "اطرح سؤالًا"],

  // ── Chat ────────────────────────────────────────────────────────────────────
  "chat.placeholder": ["Ask me anything…", "Demande-moi ce que tu veux…", "Pregúntame lo que quieras…", "Pergunte o que quiser…", "اسألني أي شيء…"],
  "chat.continue": ["Continue…", "Continuer…", "Continuar…", "Continuar…", "تابع…"],
  "chat.send": ["Send", "Envoyer", "Enviar", "Enviar", "إرسال"],
  "chat.fixIt": ["Fix it in {agent}", "Corriger dans {agent}", "Arreglarlo en {agent}", "Corrigir no {agent}", "أصلحه في {agent}"],
  "chat.notNow": ["Not now", "Pas maintenant", "Ahora no", "Agora não", "ليس الآن"],
  "chat.fixSent": ["Sent. {agent} is applying the fix.", "Envoyé. {agent} applique la correction.", "Enviado. {agent} está aplicando el arreglo.", "Enviado. {agent} está aplicando a correção.", "تم الإرسال. {agent} يطبّق الإصلاح الآن."],
  "chat.fixQueued": ["Ready. {agent} gets the fix the next time it stops or you send it a message.", "C'est prêt. {agent} recevra la correction dès qu'il s'arrête ou que tu lui écris.", "Listo. {agent} recibirá el arreglo cuando se detenga o le escribas.", "Pronto. {agent} recebe a correção quando parar ou quando você escrever para ele.", "جاهز. سيتلقى {agent} الإصلاح عندما يتوقف أو عندما تراسله."],
  "chat.fixFailed": ["Couldn't send the fix: {err}", "Impossible d'envoyer la correction : {err}", "No se pudo enviar el arreglo: {err}", "Não foi possível enviar a correção: {err}", "تعذّر إرسال الإصلاح: {err}"],
  "limit": [
    "Your free Gemini limit is used up for now. It resets on its own, usually within a day. You can also pick a lighter model or add a second free key in Settings → AI chat.",
    "Ta limite gratuite Gemini est épuisée pour l'instant. Elle se réinitialise toute seule, en général dans la journée. Tu peux aussi choisir un modèle plus léger ou ajouter une deuxième clé gratuite dans Réglages → Chat IA.",
    "Tu límite gratuito de Gemini se agotó por ahora. Se renueva solo, normalmente en un día. También puedes elegir un modelo más ligero o añadir una segunda clave gratuita en Ajustes → Chat IA.",
    "Seu limite gratuito do Gemini acabou por enquanto. Ele se renova sozinho, normalmente em um dia. Você também pode escolher um modelo mais leve ou adicionar uma segunda chave grátis em Configurações → Chat IA.",
    "انتهى حدّك المجاني في Gemini حاليًا. سيتجدد تلقائيًا، عادةً خلال يوم. يمكنك أيضًا اختيار نموذج أخف أو إضافة مفتاح مجاني ثانٍ من الإعدادات ← دردشة الذكاء الاصطناعي.",
  ],

  // ── Voice ─────────────────────────────────────────────────────────────────
  "voice.speak": ["Speak to Emery", "Parler à Emery", "Hablar con Emery", "Falar com o Emery", "تحدث إلى Emery"],
  "voice.listening": ["Listening… click the mic again when you're done", "J'écoute… reclique sur le micro quand tu as fini", "Escuchando… pulsa el micro otra vez al terminar", "Ouvindo… clique no microfone de novo quando terminar", "أستمع… انقر الميكروفون مرة أخرى عند الانتهاء"],
  "voice.micBlocked": [
    "Emery can't use the microphone. Check Windows Settings → Privacy & security → Microphone, and allow desktop apps.",
    "Emery ne peut pas utiliser le micro. Vérifie Paramètres Windows → Confidentialité et sécurité → Microphone, et autorise les applications de bureau.",
    "Emery no puede usar el micrófono. Revisa Configuración de Windows → Privacidad y seguridad → Micrófono y permite las aplicaciones de escritorio.",
    "O Emery não consegue usar o microfone. Veja Configurações do Windows → Privacidade e segurança → Microfone e permita aplicativos da área de trabalho.",
    "لا يستطيع Emery استخدام الميكروفون. افتح إعدادات Windows ← الخصوصية والأمان ← الميكروفون واسمح لتطبيقات سطح المكتب.",
  ],
  "voice.nothing": ["I didn't hear anything. Try again a little closer to the mic.", "Je n'ai rien entendu. Réessaie un peu plus près du micro.", "No oí nada. Inténtalo otra vez más cerca del micrófono.", "Não ouvi nada. Tente de novo mais perto do microfone.", "لم أسمع شيئًا. حاول مرة أخرى بالقرب من الميكروفون."],
  "voice.noted": ["Saved in {path}", "Enregistré dans {path}", "Guardado en {path}", "Salvo em {path}", "حُفظ في {path}"],
  "voice.noFiles": ["No file found with that name in Desktop, Documents, Downloads, Pictures, Videos or Music.", "Aucun fichier trouvé avec ce nom dans Bureau, Documents, Téléchargements, Images, Vidéos ou Musique.", "No se encontró ningún archivo con ese nombre en Escritorio, Documentos, Descargas, Imágenes, Vídeos o Música.", "Nenhum arquivo encontrado com esse nome em Área de Trabalho, Documentos, Downloads, Imagens, Vídeos ou Músicas.", "لم يُعثر على ملف بهذا الاسم في سطح المكتب أو المستندات أو التنزيلات أو الصور أو الفيديو أو الموسيقى."],
  "voice.showFolder": ["Show in folder", "Afficher dans le dossier", "Mostrar en la carpeta", "Mostrar na pasta", "إظهار في المجلد"],
  "voice.draftNote": ["Nothing is sent for you: check it and press Send yourself.", "Rien n'est envoyé à ta place : vérifie et appuie toi-même sur Envoyer.", "No se envía nada por ti: revísalo y pulsa Enviar tú mismo.", "Nada é enviado por você: confira e aperte Enviar.", "لا يُرسل شيء نيابةً عنك: راجعه واضغط إرسال بنفسك."],

  // ── Agent steps ─────────────────────────────────────────────────────────────
  "step.failed": ["⚠ failed", "⚠ échec", "⚠ falló", "⚠ falhou", "⚠ فشل"],
  "step.subagent": ["+ helper agent", "+ agent assistant", "+ agente ayudante", "+ agente ajudante", "+ وكيل مساعد"],
  "step.subagentDone": ["• helper done", "• assistant terminé", "• ayudante listo", "• ajudante concluído", "• انتهى المساعد"],
  "failed.shown": ["⚠ {tool} failed: {what}", "⚠ {tool} a échoué : {what}", "⚠ {tool} falló: {what}", "⚠ {tool} falhou: {what}", "⚠ فشل {tool}: {what}"],
  "tool.Bash": ["Runs", "Exécute", "Ejecuta", "Executa", "يشغّل"],
  "tool.PowerShell": ["Runs", "Exécute", "Ejecuta", "Executa", "يشغّل"],
  "tool.Read": ["Reads", "Lit", "Lee", "Lê", "يقرأ"],
  "tool.Write": ["Writes", "Écrit", "Escribe", "Escreve", "يكتب"],
  "tool.Edit": ["Edits", "Modifie", "Edita", "Edita", "يعدّل"],
  "tool.MultiEdit": ["Edits", "Modifie", "Edita", "Edita", "يعدّل"],
  "tool.Glob": ["Finds", "Cherche", "Busca", "Procura", "يبحث"],
  "tool.Grep": ["Searches", "Recherche", "Busca", "Pesquisa", "يبحث"],
  "tool.WebSearch": ["Web search", "Recherche web", "Búsqueda web", "Pesquisa web", "بحث في الويب"],
  "tool.WebFetch": ["Fetches", "Récupère", "Descarga", "Busca", "يجلب"],
  "tool.TodoWrite": ["Tasks", "Tâches", "Tareas", "Tarefas", "المهام"],
  "tool.Task": ["Agent", "Agent", "Agente", "Agente", "وكيل"],
  "tool.LS": ["Lists", "Liste", "Lista", "Lista", "يعرض"],
  // Gemini CLI tool names
  "tool.run_shell_command": ["Runs", "Exécute", "Ejecuta", "Executa", "يشغّل"],
  "tool.read_file": ["Reads", "Lit", "Lee", "Lê", "يقرأ"],
  "tool.write_file": ["Writes", "Écrit", "Escribe", "Escreve", "يكتب"],
  "tool.replace": ["Edits", "Modifie", "Edita", "Edita", "يعدّل"],
  "tool.google_web_search": ["Web search", "Recherche web", "Búsqueda web", "Pesquisa web", "بحث في الويب"],

  // ── Settings window ─────────────────────────────────────────────────────────
  "s.installed": [
    "Emery is hooked into your {agent} sessions, in VS Code, Cursor or any terminal. What it runs shows up in the island, and when a command fails Emery explains why.",
    "Emery est branché sur tes sessions {agent}, dans VS Code, Cursor ou n'importe quel terminal. Ce qu'il exécute s'affiche dans l'île, et quand une commande échoue, Emery explique pourquoi.",
    "Emery está conectado a tus sesiones de {agent}, en VS Code, Cursor o cualquier terminal. Lo que ejecuta aparece en la isla y, cuando un comando falla, Emery explica por qué.",
    "O Emery está conectado às suas sessões do {agent}, no VS Code, Cursor ou qualquer terminal. O que ele executa aparece na ilha e, quando um comando falha, o Emery explica por quê.",
    "Emery متصل بجلسات {agent} في VS Code أو Cursor أو أي طرفية. ما يشغّله يظهر في الجزيرة، وعندما يفشل أمر يشرح Emery السبب.",
  ],
  "s.notInstalled": [
    "Install the hooks to see your {agent} sessions in the island, in VS Code, Cursor or any terminal, and get failed commands explained.",
    "Installe les hooks pour voir tes sessions {agent} dans l'île, dans VS Code, Cursor ou n'importe quel terminal, et avoir les commandes qui échouent expliquées.",
    "Instala los hooks para ver tus sesiones de {agent} en la isla, en VS Code, Cursor o cualquier terminal, y recibir explicaciones de los comandos que fallan.",
    "Instale os hooks para ver suas sessões do {agent} na ilha, no VS Code, Cursor ou qualquer terminal, e ter os comandos que falham explicados.",
    "ثبّت الخطافات لترى جلسات {agent} في الجزيرة، في VS Code أو Cursor أو أي طرفية، ولتحصل على شرح للأوامر التي تفشل.",
  ],
  "s.cliKey": ["Gemini CLI key", "Clé Gemini CLI", "Clave de Gemini CLI", "Chave do Gemini CLI", "مفتاح Gemini CLI"],
  "s.cliKeyHint": [
    "Its own key, separate from Emery's chat key, so each has its own free allowance. Make a second key at aistudio.google.com/apikey with \"Create API key in new project\". After saving, close and reopen your terminal (and VS Code or Cursor), then choose \"Use Gemini API Key\" in Gemini CLI.",
    "Sa propre clé, séparée de celle du chat d'Emery, pour que chacun ait sa propre limite gratuite. Crée une deuxième clé sur aistudio.google.com/apikey avec « Create API key in new project ». Après l'enregistrement, ferme et rouvre ton terminal (et VS Code ou Cursor), puis choisis « Use Gemini API Key » dans Gemini CLI.",
    "Su propia clave, separada de la del chat de Emery, para que cada uno tenga su propio límite gratuito. Crea una segunda clave en aistudio.google.com/apikey con «Create API key in new project». Después de guardar, cierra y vuelve a abrir la terminal (y VS Code o Cursor) y elige «Use Gemini API Key» en Gemini CLI.",
    "Uma chave própria, separada da do chat do Emery, para cada um ter seu limite grátis. Crie uma segunda chave em aistudio.google.com/apikey com \"Create API key in new project\". Depois de salvar, feche e reabra o terminal (e o VS Code ou Cursor) e escolha \"Use Gemini API Key\" no Gemini CLI.",
    "مفتاح خاص به، منفصل عن مفتاح دردشة Emery، ليكون لكلٍّ منهما حدّه المجاني. أنشئ مفتاحًا ثانيًا من aistudio.google.com/apikey عبر «Create API key in new project». بعد الحفظ أغلق الطرفية وأعد فتحها (وكذلك VS Code أو Cursor)، ثم اختر «Use Gemini API Key» في Gemini CLI.",
  ],
  "s.cliKeySaved": ["Saved for Gemini CLI. Reopen your terminal to use it.", "Enregistrée pour Gemini CLI. Rouvre ton terminal pour l'utiliser.", "Guardada para Gemini CLI. Vuelve a abrir la terminal para usarla.", "Salva para o Gemini CLI. Reabra o terminal para usar.", "حُفظ لـ Gemini CLI. أعد فتح الطرفية لاستخدامه."],
  "s.chatKeyNote": ["This key is only for Emery's chat and voice. Gemini CLI has its own key in the Gemini CLI section above.", "Cette clé sert seulement au chat et à la voix d'Emery. Gemini CLI a sa propre clé dans la section Gemini CLI plus haut.", "Esta clave es solo para el chat y la voz de Emery. Gemini CLI tiene su propia clave en la sección Gemini CLI de arriba.", "Esta chave é só para o chat e a voz do Emery. O Gemini CLI tem a própria chave na seção Gemini CLI acima.", "هذا المفتاح لدردشة Emery وصوته فقط. لـ Gemini CLI مفتاحه الخاص في قسم Gemini CLI أعلاه."],
  "s.relay": ["Relay", "Relais", "Relé", "Relé", "المُرحِّل"],
  "s.relayMissing": [
    "emery-hook.exe is not in place yet. Restart Emery; if it still fails, build it with `cargo build -p emery-hook`.",
    "emery-hook.exe n'est pas encore en place. Redémarre Emery ; si ça échoue encore, compile-le avec `cargo build -p emery-hook`.",
    "emery-hook.exe aún no está instalado. Reinicia Emery; si sigue fallando, compílalo con `cargo build -p emery-hook`.",
    "O emery-hook.exe ainda não está no lugar. Reinicie o Emery; se continuar falhando, compile com `cargo build -p emery-hook`.",
    "الملف emery-hook.exe غير موجود بعد. أعد تشغيل Emery؛ وإن استمرت المشكلة، ابنِه بالأمر `cargo build -p emery-hook`.",
  ],
  "s.relayNotReady": ["The relay isn't installed yet.", "Le relais n'est pas encore installé.", "El relé aún no está instalado.", "O relé ainda não está instalado.", "المُرحِّل غير مثبت بعد."],
  "s.install": ["Install hooks…", "Installer les hooks…", "Instalar hooks…", "Instalar hooks…", "تثبيت الخطافات…"],
  "s.reinstall": ["Reinstall hooks…", "Réinstaller les hooks…", "Reinstalar hooks…", "Reinstalar hooks…", "إعادة تثبيت الخطافات…"],
  "s.uninstall": ["Uninstall hooks…", "Désinstaller les hooks…", "Desinstalar hooks…", "Desinstalar hooks…", "إزالة الخطافات…"],
  "s.back": ["Back", "Retour", "Volver", "Voltar", "رجوع"],
  "s.diffInstall": [
    "This is exactly what will change in your settings.json. Your own hooks are left untouched.",
    "Voici exactement ce qui va changer dans ton settings.json. Tes propres hooks ne sont pas touchés.",
    "Esto es exactamente lo que cambiará en tu settings.json. Tus propios hooks no se tocan.",
    "Isto é exatamente o que vai mudar no seu settings.json. Seus próprios hooks não são tocados.",
    "هذا بالضبط ما سيتغير في ملف settings.json. خطافاتك الخاصة لن تُمس.",
  ],
  "s.diffRemove": [
    "This removes Emery's entries only. Your own hooks are left untouched.",
    "Ceci retire uniquement les entrées d'Emery. Tes propres hooks ne sont pas touchés.",
    "Esto solo quita las entradas de Emery. Tus propios hooks no se tocan.",
    "Isto remove apenas as entradas do Emery. Seus próprios hooks não são tocados.",
    "هذا يزيل مدخلات Emery فقط. خطافاتك الخاصة لن تُمس.",
  ],
  "s.backup": ["Backup → {path}", "Sauvegarde → {path}", "Copia → {path}", "Cópia → {path}", "نسخة احتياطية ← {path}"],
  "s.write": ["Back up and write", "Sauvegarder et écrire", "Copiar y escribir", "Copiar e gravar", "احفظ نسخة واكتب"],
  "s.remove": ["Back up and remove", "Sauvegarder et retirer", "Copiar y quitar", "Copiar e remover", "احفظ نسخة واحذف"],
  "s.done": [
    "Done. Previous settings saved as {path}. Open a new {agent} session to pick the hooks up.",
    "C'est fait. Anciens réglages sauvegardés dans {path}. Ouvre une nouvelle session {agent} pour activer les hooks.",
    "Listo. Ajustes anteriores guardados en {path}. Abre una nueva sesión de {agent} para activar los hooks.",
    "Pronto. Configurações anteriores salvas em {path}. Abra uma nova sessão do {agent} para ativar os hooks.",
    "تم. حُفظت الإعدادات السابقة في {path}. افتح جلسة {agent} جديدة لتفعيل الخطافات.",
  ],
  "s.writeFailed": ["Could not write: {err}", "Écriture impossible : {err}", "No se pudo escribir: {err}", "Não foi possível gravar: {err}", "تعذّرت الكتابة: {err}"],
  "s.aiChat": ["AI chat", "Chat IA", "Chat IA", "Chat IA", "دردشة الذكاء الاصطناعي"],
  "s.chatWith": ["Chat with", "Discuter avec", "Chatear con", "Conversar com", "الدردشة مع"],
  "s.geminiFree": ["Google Gemini (free)", "Google Gemini (gratuit)", "Google Gemini (gratis)", "Google Gemini (grátis)", "Google Gemini (مجاني)"],
  "s.claudePaid": ["Anthropic Claude (paid key)", "Anthropic Claude (clé payante)", "Anthropic Claude (clave de pago)", "Anthropic Claude (chave paga)", "Anthropic Claude (مفتاح مدفوع)"],
  "s.geminiHint": [
    "Get a free key at aistudio.google.com/apikey (sign in with your Google account, click Create API key), then paste it here.",
    "Obtiens une clé gratuite sur aistudio.google.com/apikey (connecte-toi avec ton compte Google, clique sur Create API key), puis colle-la ici.",
    "Consigue una clave gratis en aistudio.google.com/apikey (entra con tu cuenta de Google, pulsa Create API key) y pégala aquí.",
    "Pegue uma chave grátis em aistudio.google.com/apikey (entre com sua conta Google, clique em Create API key) e cole aqui.",
    "احصل على مفتاح مجاني من aistudio.google.com/apikey (سجّل الدخول بحساب Google واضغط Create API key) ثم الصقه هنا.",
  ],
  "s.openaiPaid": ["OpenAI (paid key)", "OpenAI (clé payante)", "OpenAI (clave de pago)", "OpenAI (chave paga)", "OpenAI (مفتاح مدفوع)"],
  "s.openaiKey": ["OpenAI key", "Clé OpenAI", "Clave OpenAI", "Chave OpenAI", "مفتاح OpenAI"],
  "s.openaiModel": ["OpenAI model", "Modèle OpenAI", "Modelo OpenAI", "Modelo OpenAI", "نموذج OpenAI"],
  "s.openaiHint": [
    "Get a key at platform.openai.com/api-keys. OpenAI charges for every message: there is no free tier.",
    "Obtiens une clé sur platform.openai.com/api-keys. OpenAI facture chaque message : il n'y a pas d'offre gratuite.",
    "Consigue una clave en platform.openai.com/api-keys. OpenAI cobra cada mensaje: no hay plan gratuito.",
    "Pegue uma chave em platform.openai.com/api-keys. A OpenAI cobra por cada mensagem: não há plano grátis.",
    "احصل على مفتاح من platform.openai.com/api-keys. تحتسب OpenAI كل رسالة: لا توجد خطة مجانية.",
  ],
  "chat.noKey": ["no key", "pas de clé", "sin clave", "sem chave", "بلا مفتاح"],
  "chat.free": ["free", "gratuit", "gratis", "grátis", "مجاني"],
  "s.geminiKey": ["Gemini key", "Clé Gemini", "Clave Gemini", "Chave Gemini", "مفتاح Gemini"],
  "s.geminiModel": ["Gemini model", "Modèle Gemini", "Modelo Gemini", "Modelo Gemini", "نموذج Gemini"],
  "s.claudeKey": ["Claude key", "Clé Claude", "Clave Claude", "Chave Claude", "مفتاح Claude"],
  "s.claudeModel": ["Claude model", "Modèle Claude", "Modelo Claude", "Modelo Claude", "نموذج Claude"],
  "s.stored": ["••••••••  (stored)", "••••••••  (enregistrée)", "••••••••  (guardada)", "••••••••  (salva)", "••••••••  (محفوظ)"],
  "s.saveKey": ["Save key", "Enregistrer", "Guardar clave", "Salvar chave", "حفظ المفتاح"],
  "s.save": ["Save", "Enregistrer", "Guardar", "Salvar", "حفظ"],
  "s.removeKey": ["Remove", "Retirer", "Quitar", "Remover", "إزالة"],
  "s.keySaved": ["Saved in the Windows Credential Manager. It never touches disk.", "Enregistrée dans le Gestionnaire d'identifiants Windows. Elle n'est jamais écrite sur le disque.", "Guardada en el Administrador de credenciales de Windows. Nunca toca el disco.", "Salva no Gerenciador de Credenciais do Windows. Nunca vai para o disco.", "حُفظ في مدير بيانات الاعتماد في Windows. لا يُكتب على القرص أبدًا."],
  "s.keyRemoved": ["Key removed.", "Clé retirée.", "Clave quitada.", "Chave removida.", "أُزيل المفتاح."],
  "s.saveFailed": ["Could not save: {err}", "Enregistrement impossible : {err}", "No se pudo guardar: {err}", "Não foi possível salvar: {err}", "تعذّر الحفظ: {err}"],
  "s.removeFailed": ["Could not remove: {err}", "Suppression impossible : {err}", "No se pudo quitar: {err}", "Não foi possível remover: {err}", "تعذّرت الإزالة: {err}"],
  "s.integrations": ["Integrations", "Intégrations", "Integraciones", "Integrações", "التكاملات"],
  "s.integrationsNote": [
    "Pick up to {max} pills to show next to Emery — {used}/{max} in use. Keys are stored in the Windows Credential Manager, never on disk.",
    "Choisis jusqu'à {max} pastilles à côté d'Emery — {used}/{max} utilisées. Les clés sont dans le Gestionnaire d'identifiants Windows, jamais sur le disque.",
    "Elige hasta {max} píldoras junto a Emery: {used}/{max} en uso. Las claves se guardan en el Administrador de credenciales de Windows, nunca en disco.",
    "Escolha até {max} pílulas ao lado do Emery — {used}/{max} em uso. As chaves ficam no Gerenciador de Credenciais do Windows, nunca no disco.",
    "اختر حتى {max} أزرار بجانب Emery — {used}/{max} مستخدمة. تُحفظ المفاتيح في مدير بيانات الاعتماد في Windows، وليس على القرص.",
  ],
  "s.general": ["General", "Général", "General", "Geral", "عام"],
  "s.sound": ["Sound", "Son", "Sonido", "Som", "الصوت"],
  "s.lofi": ["Lofi music", "Musique lofi", "Música lofi", "Música lofi", "موسيقى لوفاي"],
  "s.lofiHint": ["plays while an agent works", "pendant qu'un agent travaille", "suena mientras un agente trabaja", "toca enquanto um agente trabalha", "تُشغَّل أثناء عمل الوكيل"],
  "s.autoClose": ["Auto-close", "Fermeture auto", "Cierre automático", "Fechar sozinho", "إغلاق تلقائي"],
  "s.autoCloseHint": ["seconds after you leave the island", "secondes après avoir quitté l'île", "segundos después de salir de la isla", "segundos depois de sair da ilha", "ثوانٍ بعد مغادرة الجزيرة"],
  "s.screen": ["Island lives on", "L'île vit sur", "La isla vive en", "A ilha fica em", "مكان الجزيرة"],
  "s.mainDisplay": ["Main display", "Écran principal", "Pantalla principal", "Tela principal", "الشاشة الرئيسية"],
  "s.cursorDisplay": ["Display under the cursor", "Écran sous le curseur", "Pantalla bajo el cursor", "Tela sob o cursor", "الشاشة تحت المؤشر"],
  "s.autostart": ["Launch at startup", "Lancer au démarrage", "Abrir al iniciar", "Abrir ao iniciar", "التشغيل عند بدء النظام"],
  "s.language": ["Language", "Langue", "Idioma", "Idioma", "اللغة"],
  "s.languageAuto": ["Same as Windows", "Comme Windows", "Igual que Windows", "Igual ao Windows", "مثل Windows"],
  "s.shortcut": ["Shortcut", "Raccourci", "Atajo", "Atalho", "اختصار"],
  "s.voiceShortcut": ["Voice shortcut", "Raccourci vocal", "Atajo de voz", "Atalho de voz", "اختصار الصوت"],
  "s.voiceShortcutHint": ["opens Emery listening: say what to do.", "ouvre Emery en écoute : dis ce qu'il faut faire.", "abre Emery escuchando: di qué hacer.", "abre o Emery ouvindo: diga o que fazer.", "يفتح Emery وهو يستمع: قل ما تريد."],
  "s.shortcutHint": ["opens Emery from anywhere. Click the box, then press your keys.", "ouvre Emery de partout. Clique dans la case, puis appuie sur tes touches.", "abre Emery desde cualquier lugar. Haz clic en el cuadro y pulsa tus teclas.", "abre o Emery de qualquer lugar. Clique na caixa e pressione suas teclas.", "يفتح Emery من أي مكان. انقر المربع ثم اضغط مفاتيحك."],
  "s.shortcutPress": ["Press keys…", "Appuie sur les touches…", "Pulsa las teclas…", "Pressione as teclas…", "اضغط المفاتيح…"],
  "s.shortcutOff": ["Off", "Désactivé", "Desactivado", "Desligado", "متوقف"],
  "s.shortcutReset": ["Reset", "Par défaut", "Restablecer", "Padrão", "افتراضي"],
  "s.shortcutSaved": ["Shortcut saved.", "Raccourci enregistré.", "Atajo guardado.", "Atalho salvo.", "حُفظ الاختصار."],
  "s.privacy": ["No telemetry. Network requests only go to the services you configure yourself.", "Aucune télémétrie. Les requêtes réseau ne vont qu'aux services que tu configures toi-même.", "Sin telemetría. Las peticiones de red solo van a los servicios que tú configuras.", "Sem telemetria. As requisições de rede só vão para os serviços que você mesmo configura.", "لا قياس عن بُعد. الطلبات الشبكية تذهب فقط إلى الخدمات التي تضبطها بنفسك."],

  // ── Wardrobe ──────────────────────────────────────────────────────────────
  "w.title": ["Emery's look", "Le style d'Emery", "El estilo de Emery", "O visual do Emery", "مظهر Emery"],
  "w.hint": ["Pick a colour and an outfit. Auto changes the outfit with the seasons and holidays.", "Choisis une couleur et une tenue. Auto change la tenue selon les saisons et les fêtes.", "Elige un color y un atuendo. Auto cambia el atuendo con las estaciones y las fiestas.", "Escolha uma cor e uma roupa. Auto muda a roupa com as estações e os feriados.", "اختر لونًا وزيًّا. «تلقائي» يغيّر الزي مع الفصول والأعياد."],
  "w.colour": ["Colour", "Couleur", "Color", "Cor", "اللون"],
  "w.none": ["Nothing", "Rien", "Nada", "Nada", "بلا زي"],
  "w.auto": ["Auto (seasons)", "Auto (saisons)", "Auto (estaciones)", "Auto (estações)", "تلقائي (الفصول)"],
  "w.everyday": ["Every day", "Tous les jours", "Diario", "Dia a dia", "كل يوم"],
  "w.spring": ["Spring", "Printemps", "Primavera", "Primavera", "الربيع"],
  "w.summer": ["Summer", "Été", "Verano", "Verão", "الصيف"],
  "w.autumn": ["Autumn", "Automne", "Otoño", "Outono", "الخريف"],
  "w.winter": ["Winter", "Hiver", "Invierno", "Inverno", "الشتاء"],
  "c.coral": ["Coral", "Corail", "Coral", "Coral", "مرجاني"],
  "c.ocean": ["Ocean", "Océan", "Océano", "Oceano", "محيط"],
  "c.lilac": ["Lilac", "Lilas", "Lila", "Lilás", "ليلكي"],
  "c.mint": ["Mint", "Menthe", "Menta", "Menta", "نعناعي"],
  "c.sunset": ["Sunset", "Coucher de soleil", "Atardecer", "Pôr do sol", "غروب"],
  "c.grape": ["Grape", "Raisin", "Uva", "Uva", "عنبي"],
  "c.honey": ["Honey", "Miel", "Miel", "Mel", "عسلي"],
  "c.midnight": ["Midnight", "Minuit", "Medianoche", "Meia-noite", "منتصف الليل"],
  "o.headphones": ["Lofi headphones", "Casque lofi", "Auriculares lofi", "Fones lofi", "سماعات لوفاي"],
  "o.captain": ["Captain's cap", "Casquette de capitaine", "Gorra de capitán", "Quepe de capitão", "قبعة القبطان"],
  "o.bowtie": ["Bow tie", "Nœud papillon", "Pajarita", "Gravata-borboleta", "ربطة فراشة"],
  "o.tophat": ["Top hat", "Haut-de-forme", "Sombrero de copa", "Cartola", "قبعة عالية"],
  "o.flowercrown": ["Flower crown", "Couronne de fleurs", "Corona de flores", "Coroa de flores", "تاج زهور"],
  "o.sprout": ["Sprout", "Pousse", "Brote", "Broto", "برعم"],
  "o.butterfly": ["Butterfly", "Papillon", "Mariposa", "Borboleta", "فراشة"],
  "o.bunny": ["Bunny ears", "Oreilles de lapin", "Orejas de conejo", "Orelhas de coelho", "أذنا أرنب"],
  "o.snorkel": ["Snorkel", "Masque et tuba", "Esnórquel", "Snorkel", "قناع غطس"],
  "o.strawhat": ["Straw hat", "Chapeau de paille", "Sombrero de paja", "Chapéu de palha", "قبعة قش"],
  "o.lei": ["Flower lei", "Collier de fleurs", "Collar de flores", "Colar de flores", "قلادة زهور"],
  "o.heartshades": ["Heart shades", "Lunettes cœur", "Gafas de corazón", "Óculos de coração", "نظارة قلوب"],
  "o.mapleleaf": ["Maple leaf", "Feuille d'érable", "Hoja de arce", "Folha de bordo", "ورقة قيقب"],
  "o.mushroom": ["Mushroom cap", "Chapeau champignon", "Gorro de seta", "Chapéu de cogumelo", "قبعة فطر"],
  "o.umbrella": ["Umbrella", "Parapluie", "Paraguas", "Guarda-chuva", "مظلة"],
  "o.batwings": ["Bat wings", "Ailes de chauve-souris", "Alas de murciélago", "Asas de morcego", "أجنحة خفاش"],
  "o.earmuffs": ["Earmuffs", "Cache-oreilles", "Orejeras", "Protetores de orelha", "غطاء أذنين"],
  "o.goggles": ["Ski goggles", "Masque de ski", "Gafas de esquí", "Óculos de esqui", "نظارة تزلج"],
  "o.antlers": ["Reindeer", "Renne", "Reno", "Rena", "رنّة"],
  "o.cocoa": ["Hot cocoa", "Chocolat chaud", "Chocolate caliente", "Chocolate quente", "كاكاو ساخن"],

  // ── Emery on your phone ─────────────────────────────────────────────────
  "phone.help": [
    "🐙 Hi, it's Emery!\n\nAsk me anything, I answer here.\n• status: what your coding agent is doing\n• note: … saves a note on your PC\n• /new: start a fresh conversation",
    "🐙 Salut, c'est Emery !\n\nDemande-moi ce que tu veux, je réponds ici.\n• status : ce que fait ton agent de code\n• note : … enregistre une note sur ton PC\n• /new : nouvelle conversation",
    "🐙 ¡Hola, soy Emery!\n\nPregúntame lo que quieras, respondo aquí.\n• status: qué está haciendo tu agente\n• nota: … guarda una nota en tu PC\n• /new: conversación nueva",
    "🐙 Oi, é o Emery!\n\nPergunte o que quiser, eu respondo aqui.\n• status: o que seu agente está fazendo\n• nota: … salva uma nota no seu PC\n• /new: nova conversa",
    "🐙 مرحبًا، أنا Emery!\n\nاسألني أي شيء وسأجيب هنا.\n• status: ماذا يفعل وكيلك البرمجي\n• ملاحظة: … تحفظ ملاحظة على حاسوبك\n• /new: محادثة جديدة",
  ],
  "phone.newChat": ["🐙 Fresh start. Ask me anything.", "🐙 On repart de zéro. Demande-moi ce que tu veux.", "🐙 Empezamos de nuevo. Pregúntame lo que quieras.", "🐙 Começando do zero. Pergunte o que quiser.", "🐙 بداية جديدة. اسألني أي شيء."],
  "phone.noted": ["📝 Saved on your PC: {path}", "📝 Enregistré sur ton PC : {path}", "📝 Guardado en tu PC: {path}", "📝 Salvo no seu PC: {path}", "📝 حُفظ على حاسوبك: {path}"],
  "phone.nothing": ["🐙 Nothing is running on your PC right now.", "🐙 Rien ne tourne sur ton PC en ce moment.", "🐙 No hay nada en marcha en tu PC ahora.", "🐙 Nada está rodando no seu PC agora.", "🐙 لا شيء يعمل على حاسوبك الآن."],
  "phone.statusTitle": ["🐙 On your PC right now:", "🐙 Sur ton PC en ce moment :", "🐙 En tu PC ahora mismo:", "🐙 No seu PC agora:", "🐙 على حاسوبك الآن:"],
  "phone.waiting": ["⏳ waiting for your permission: {what}", "⏳ attend ta permission : {what}", "⏳ espera tu permiso: {what}", "⏳ aguardando sua permissão: {what}", "⏳ ينتظر إذنك: {what}"],
  "phone.sendTitle": ["Send the last answer to my phone", "Envoyer la dernière réponse sur mon téléphone", "Enviar la última respuesta a mi teléfono", "Enviar a última resposta para o meu celular", "أرسل آخر إجابة إلى هاتفي"],
  "phone.sent": ["📱 Sent to your phone.", "📱 Envoyé sur ton téléphone.", "📱 Enviado a tu teléfono.", "📱 Enviado para o seu celular.", "📱 أُرسل إلى هاتفك."],
  "state.idle": ["idle", "au repos", "en reposo", "parado", "خامل"],
  "state.working": ["working", "au travail", "trabajando", "trabalhando", "يعمل"],
  "state.thinking": ["thinking", "réfléchit", "pensando", "pensando", "يفكر"],
  "state.approval": ["needs your permission", "attend ta permission", "necesita tu permiso", "precisa da sua permissão", "يحتاج إذنك"],
  "state.question": ["has a question", "a une question", "tiene una pregunta", "tem uma pergunta", "لديه سؤال"],
  "state.finished": ["finished", "a terminé", "terminó", "terminou", "انتهى"],
  "state.error": ["stopped on an error", "arrêté sur une erreur", "se detuvo por un error", "parou por um erro", "توقف بسبب خطأ"],

  // ── Telegram ────────────────────────────────────────────────────────────────
  "tg.title": ["Telegram (your phone)", "Telegram (ton téléphone)", "Telegram (tu teléfono)", "Telegram (seu celular)", "تيليجرام (هاتفك)"],
  "tg.hint": [
    "Get Emery's alerts on your phone and answer Allow or Deny from there. 1) In Telegram, message @BotFather, send /newbot and copy the token. 2) Paste it below and save. 3) Send any message to your new bot, then click Find my chat.",
    "Reçois les alertes d'Emery sur ton téléphone et réponds Autoriser ou Refuser depuis là. 1) Dans Telegram, écris à @BotFather, envoie /newbot et copie le token. 2) Colle-le ci-dessous et enregistre. 3) Envoie un message à ton nouveau bot, puis clique sur Trouver ma conversation.",
    "Recibe las alertas de Emery en tu teléfono y responde Permitir o Denegar desde ahí. 1) En Telegram, escribe a @BotFather, envía /newbot y copia el token. 2) Pégalo abajo y guarda. 3) Envía un mensaje a tu nuevo bot y pulsa Buscar mi chat.",
    "Receba os alertas do Emery no celular e responda Permitir ou Negar por lá. 1) No Telegram, fale com @BotFather, envie /newbot e copie o token. 2) Cole abaixo e salve. 3) Mande qualquer mensagem para o seu novo bot e clique em Encontrar meu chat.",
    "استلم تنبيهات Emery على هاتفك وأجب بالسماح أو الرفض من هناك. 1) في تيليجرام راسل @BotFather وأرسل ‎/newbot وانسخ الرمز. 2) الصقه أدناه واحفظه. 3) أرسل أي رسالة إلى البوت الجديد ثم اضغط «ابحث عن محادثتي».",
  ],
  "tg.token": ["Bot token", "Token du bot", "Token del bot", "Token do bot", "رمز البوت"],
  "tg.chat": ["Chat ID", "ID de conversation", "ID del chat", "ID do chat", "معرّف المحادثة"],
  "tg.find": ["Find my chat", "Trouver ma conversation", "Buscar mi chat", "Encontrar meu chat", "ابحث عن محادثتي"],
  "tg.test": ["Send a test", "Envoyer un test", "Enviar prueba", "Enviar teste", "إرسال تجربة"],
  "tg.enabled": ["Alerts on my phone", "Alertes sur mon téléphone", "Alertas en mi teléfono", "Alertas no meu celular", "تنبيهات على هاتفي"],
  "tg.approve": ["Allow / Deny from my phone", "Autoriser / Refuser depuis mon téléphone", "Permitir / Denegar desde mi teléfono", "Permitir / Negar pelo celular", "السماح / الرفض من هاتفي"],
  "tg.onlyAway": ["Only when I'm away from the PC", "Seulement quand je ne suis pas au PC", "Solo cuando no estoy en el PC", "Só quando eu estiver longe do PC", "فقط عندما أكون بعيدًا عن الحاسوب"],
  "tg.found": ["Found your chat: {name}.", "Conversation trouvée : {name}.", "Chat encontrado: {name}.", "Chat encontrado: {name}.", "تم العثور على محادثتك: {name}."],
  "tg.notFound": ["No message found. Send any message to your bot in Telegram, then try again.", "Aucun message trouvé. Envoie un message à ton bot dans Telegram, puis réessaie.", "No se encontró ningún mensaje. Envía un mensaje a tu bot en Telegram y vuelve a intentarlo.", "Nenhuma mensagem encontrada. Mande uma mensagem para o seu bot no Telegram e tente de novo.", "لم يُعثر على رسالة. أرسل أي رسالة إلى البوت في تيليجرام ثم أعد المحاولة."],
  "tg.testSent": ["Test sent. Check your phone.", "Test envoyé. Regarde ton téléphone.", "Prueba enviada. Mira tu teléfono.", "Teste enviado. Olhe seu celular.", "أُرسلت التجربة. تفقد هاتفك."],
  "tg.error": ["Telegram said: {err}", "Telegram a répondu : {err}", "Telegram respondió: {err}", "O Telegram respondeu: {err}", "رد تيليجرام: {err}"],
  "tg.privacy": [
    "Only your chat can answer: messages from anyone else are ignored. The token stays in the Windows Credential Manager.",
    "Seule ta conversation peut répondre : les messages des autres sont ignorés. Le token reste dans le Gestionnaire d'identifiants Windows.",
    "Solo tu chat puede responder: los mensajes de otros se ignoran. El token se queda en el Administrador de credenciales de Windows.",
    "Só o seu chat pode responder: mensagens de outras pessoas são ignoradas. O token fica no Gerenciador de Credenciais do Windows.",
    "محادثتك وحدها يمكنها الرد: تُتجاهل رسائل الآخرين. يبقى الرمز في مدير بيانات الاعتماد في Windows.",
  ],
};

let current: Lang = "en";

/** Picks the language: a fixed one, or "auto" = whatever Windows reports. */
export function setLanguage(pref: string | undefined): Lang {
  const wanted = (pref && pref !== "auto" ? pref : navigator.language || "en").slice(0, 2).toLowerCase();
  current = (LANGS as string[]).includes(wanted) ? (wanted as Lang) : "en";
  document.documentElement.lang = current;
  return current;
}

export function lang(): Lang {
  return current;
}

/** "Answer in this language: …" for the chat model. */
export function promptLanguage(): string {
  return PROMPT_NAMES[current];
}

/** The string for `key` in the current language, with {name} placeholders filled. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const row = T[key];
  let s = row ? row[LANGS.indexOf(current)] || row[0] : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Like t(), but undefined when there is no entry (for optional labels). */
export function tMaybe(key: string): string | undefined {
  return T[key] ? t(key) : undefined;
}
