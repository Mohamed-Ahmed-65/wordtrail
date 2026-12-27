// Every visible sentence, in Arabic and English.
(() => {
  const WT = (globalThis.WT ||= {});
  const strings = {
    // [Arabic, English]
    script: ['النص', 'Transcript'], words: ['الكلمات', 'Words'], practice: ['تدريب', 'Practice'],
    search: ['ابحث في النص…', 'Search the transcript…'], close: ['إغلاق', 'Close'], settings: ['الإعدادات', 'Settings'],
    waiting: ['شغّل الفيديو… بجهّز الترجمة', 'Play the video… getting the captions'],
    noCaptions: ['مفيش ترجمة إنجليزي للفيديو ده. جرّب فيديو عليه علامة CC.', 'This video has no English captions. Try one with CC.'],
    screenMode: ['بقرأ الترجمة من على الشاشة (النص الكامل مش متاح).', 'Reading captions from the screen (full transcript unavailable).'],
    prev: ['الجملة اللي فاتت (A)', 'Previous line (A)'], replay: ['عيد الجملة (S)', 'Replay line (S)'], next: ['الجملة الجاية (D)', 'Next line (D)'],
    
    trMode: ['الترجمة (W)', 'Translation (W)'], tr_off: ['مخفية', 'Off'], tr_hover: ['لما أقرّب الماوس', 'On hover'], tr_always: ['دايمًا', 'Always'],
    turnOff: ['إيقاف WordTrail', 'Turn WordTrail off'], turnOn: ['تشغيل WordTrail', 'Turn WordTrail on'],
    guess: ['خمّن معناها من الجملة الأول…', 'First, guess the meaning from the sentence…'],
    show: ['ورّيني المعنى', 'Show meaning'], thinking: ['لحظة…', 'One moment…'],
    save: ['احفظها', 'Save'], saved: ['محفوظة', 'Saved'], know: ['عارفها', 'I know it'], unknow: ['لسه بتعلّمها', 'Still learning'],
    listen: ['اسمع النطق', 'Listen'], grammar: ['قواعد الجملة', 'Grammar'], translateLine: ['ترجم الجملة', 'Translate line'],
    needKey: ['علشان المعنى والشرح، ضيف مفتاح الـ AI بتاعك.', 'Add your AI key to get meanings and explanations.'],
    addKey: ['ضيف المفتاح', 'Add key'], definition: ['بالإنجليزي', 'In English'], example: ['مثال', 'Example'], tip: ['معلومة', 'Tip'],
    follow: ['متوقع تفهم {n}% من كلمات الفيديو', 'You likely know {n}% of this video’s words'],
    newWords: ['كلمات جديدة عليك ({n})', 'New words for you ({n})'], noNew: ['مفيش كلمات جديدة. عاش!', 'No new words. Nice!'],
    picks: ['أهم الكلمات قبل ما تتفرج', 'Key words before you watch'], times: ['{n}×', '{n}×'],
    dictation: ['إملاء', 'Dictation'], dictationHelp: ['اسمع واكتب اللي سمعته', 'Listen and type what you hear'],
    shadow: ['ترديد', 'Shadowing'], shadowHelp: ['اسمع الجملة وقولها', 'Hear the line, then say it'],
    fill: ['أكمل الفراغ', 'Fill the gap'], fillHelp: ['لعبة من جمل الفيديو، من غير AI', 'A game from this video, no AI'],
    check: ['فهمت الفيديو؟', 'Did you get it?'], checkHelp: ['5 أسئلة فهم', '5 comprehension questions'],
    summary: ['ملخص', 'Summary'], summaryHelp: ['أهم 5 نقط', 'The 5 main points'],
    back: ['رجوع', 'Back'], play: ['شغّل الجملة', 'Play line'], submit: ['صحّح', 'Check'], nextLine: ['جملة تانية', 'Next line'],
    typeHere: ['اكتب اللي سمعته…', 'Type what you hear…'], score: ['{a} من {b} كلمة', '{a} of {b} words'],
    record: ['سجّل صوتك', 'Record'], listening: ['سامعك… اتكلم', 'Listening… speak now'], heard: ['اللي سمعته: {t}', 'I heard: {t}'],
    noSpeech: ['المتصفح مش قادر يسمعك. اسمح بالمايك وجرّب تاني.', 'The browser could not hear you. Allow the microphone and try again.'],
    speechNote: ['التعرّف على الصوت خدمة من المتصفح (جوجل).', 'Speech recognition is a browser (Google) service.'],
    needLines: ['محتاج نص الفيديو الأول. شغّل الفيديو والترجمة.', 'The transcript is needed first. Play the video with captions.'],
    correct: ['صح', 'Correct'], wrong: ['الإجابة: {a}', 'Answer: {a}'], result: ['نتيجتك {a} من {b}', 'You scored {a} of {b}'],
    again: ['مرة كمان', 'Again'], error: ['حصلت مشكلة.', 'Something went wrong.'], reload: ['WordTrail اتحدّث. اعمل refresh للصفحة.', 'WordTrail was updated. Reload this page.'],

    // popup and app
    home: ['الرئيسية', 'Home'], review: ['المراجعة', 'Review'], myWords: ['كلماتي', 'My words'], write: ['الكتابة', 'Writing'],
    streak: ['يوم ورا بعض', 'day streak'], due: ['مستنية مراجعة', 'due for review'], savedToday: ['كلمة النهارده', 'saved today'], minutes: ['دقيقة النهارده', 'minutes today'],
    total: ['كلمة محفوظة', 'saved words'], knownTotal: ['كلمة عارفها', 'known words'], last14: ['آخر 14 يوم', 'Last 14 days'],
    startReview: ['ابدأ المراجعة', 'Start review'], openApp: ['افتح WordTrail', 'Open WordTrail'],
    enabled: ['شغّال على يوتيوب', 'On for YouTube'], hoverPause: ['وقّف الفيديو لما أقف على كلمة', 'Pause when I hover a word'],
    autoCaptions: ['شغّل ترجمة يوتيوب تلقائي', 'Turn captions on automatically'], 
    size: ['حجم الخط', 'Text size'], level: ['مستواك', 'Your level'], native: ['لغتك', 'Your language'], uiLang: ['لغة الواجهة', 'Interface'],
    ai: ['الذكاء الاصطناعي بتاعك', 'Your AI'], aiNote: ['مفيش حساب. المفتاح محفوظ في متصفحك وبيتبعت للمزوّد اللي تختاره بس، وهو اللي بيحاسبك على كل طلب.', 'No account. Your key stays in this browser and is sent only to the provider you pick, who bills you per request.'],
    provider: ['المزوّد', 'Provider'], server: ['عنوان السيرفر', 'Server address'], key: ['مفتاح API', 'API key'], model: ['الموديل', 'Model'],
    loadModels: ['هات الموديلات', 'Load models'], saveTest: ['احفظ وجرّب', 'Save and test'], works: ['شغّال: ', 'It works: '],
    loaded: ['{n} موديل. امسح الخانة علشان تشوفهم كلهم.', '{n} models. Clear the box to see them all.'], studyPrefs: ['طريقة المذاكرة', 'Study settings'],
    showAnswer: ['ورّيني الإجابة', 'Show answer'], knewIt: ['افتكرتها (2)', 'I remembered (2)'], notYet: ['لسه (1)', 'Not yet (1)'],
    nothingDue: ['مفيش حاجة مستنية. ارجع بكرة', 'Nothing due. Come back tomorrow'], noWords: ['احفظ كلمات وانت بتتفرج، وهتلاقيها هنا.', 'Save words while watching and they appear here.'],
    watchAgain: ['شوفها في الفيديو', 'See it in the video'], delete: ['امسح', 'Delete'], exportCsv: ['CSV', 'CSV'], exportAnki: ['Anki', 'Anki'],
    filter: ['ابحث في كلماتك…', 'Search your words…'], quiz: ['اختبار من كلماتي', 'Quiz me on my words'],
    yourText: ['اكتب هنا', 'Write here'], hint: ['اديني تلميح', 'Give me a hint'], fix: ['صحّحها', 'Correct it'], sayIt: ['قولها بالإنجليزي', 'Say it in English'],
    writeFirst: ['اكتب حاجة الأول.', 'Write something first.'],
    welcome: ['أهلًا بيك في WordTrail', 'Welcome to WordTrail'],
    step1: ['افتح أي فيديو يوتيوب إنجليزي. الترجمة هتظهر على الفيديو، وكل كلمة تقدر تدوس عليها.', 'Open any English YouTube video. Captions appear on the video and every word is clickable.'],
    step2: ['الترجمة العربي من يوتيوب ببلاش. قرّب الماوس علشان تشوفها.', 'Translations come free from YouTube. Hover to see them.'],
    step3: ['للمعنى والشرح: ضيف مفتاح AI من الإعدادات (اختياري).', 'For meanings and explanations, add an AI key in settings (optional).'],
    step4: ['احفظ الكلمات وراجعها كل يوم 5 دقايق.', 'Save words and review them 5 minutes a day.'],

    // on the video
    modeLabel: ['طريقة الفرجة (Q للمذاكرة)', 'Viewing mode (Q for study)'], modeWatch: ['تفرّج', 'Watch'], modeStudy: ['ذاكر', 'Study'], modePlay: ['اتحدّى', 'Challenge'],
    helpLabel: ['اللغة', 'Language'],
    openSheet: ['النص والكلمات والتمارين', 'Transcript, words and practice'],
    getDictionary: ['نزّل القاموس العربي المجاني', 'Download the free Arabic dictionary'],
    englishNeedsKey: ['الشرح بالإنجليزي فوق الكلمات محتاج مفتاح AI من الإعدادات.', 'English hints above words need an AI key from settings.'],
    autoHints: ['تلميحات فوق الكلمات بالـ AI (طلب واحد لكل فيديو)', 'AI hints above words (one request per video)'],
    inArabic: ['بالعربي', 'Show in Arabic'], noArabic: ['مفيش ترجمة عربي للكلمة دي.', 'No Arabic for this word.'], synonyms: ['كلمات شبهها', 'Similar words'],
    replayLine: ['عيدها', 'Again'], showTr: ['ترجمها', 'Translate'], continue: ['كمّل', 'Continue'],
    savedHere: ['حفظت {n} من الفيديو ده', 'You saved {n} from this video'], replayMoments: ['دوس على الكلمة واسمعها في مكانها.', 'Tap a word to hear it where you met it.'],

    // hearing, repeating and chunks
    hearInVideo: ['اسمعها من الفيديو', 'Hear it from the video'], hearSlow: ['اسمعها ببطء', 'Hear it slowly'],
    repeatPart: ['كرّر جزء من الفيديو', 'Repeat a part'], repeatLine: ['كرّر الجملة (R)', 'Repeat this sentence (R)'], stopRepeat: ['وقّف التكرار', 'Stop repeating'],
    loopStart: ['بداية الجزء', 'Start of the part'], loopEnd: ['نهاية الجزء', 'End of the part'], speed: ['السرعة', 'Speed'],
    saveLine: ['احفظ الجملة (B)', 'Save the sentence (B)'], saveSentence: ['احفظ الجملة', 'Save sentence'], savePart: ['احفظ الجزء ده', 'Save this part'],
    chunkTag: ['جملة', 'Chunk'], askChunk: ['معناها إيه؟ قولها بصوتك.', 'What does it mean? Say it aloud.'], askRebuild: ['قول الجملة كاملة من أول حروفها', 'Say the whole piece from its first letters'],

    showPanel: ['النص جنب الفيديو', 'Transcript beside the video'],
    history: ['السجل', 'History'], yourYear: ['سنتك', 'Your year'], thisWeek: ['الأسبوع', 'The week'],
    statMinutes: ['دقيقة', 'minutes'], statVideos: ['فيديو', 'videos'], statWords: ['حفظتها', 'saved'], statVideo1: ['فيديو', 'video'], statReview1: ['مراجعة', 'review'], cardMinute1: ['دقيقة إنجليزي', 'minute of English'], statReviews: ['مراجعة', 'reviews'],
    minShort: ['{n} دقيقة', '{n} min'], yearMinutes: ['{m} دقيقة في {d} يوم السنة دي', '{m} minutes over {d} days this year'],
    makeCard: ['اعمل كارت لليوم', 'Make a day card'], todayCard: ['كارت النهارده', 'Today’s card'],
    dayEmpty: ['مفيش حاجة في اليوم ده.', 'Nothing on this day.'],
    todayEmpty: ['لسه مفيش حاجة النهارده. اتفرّج على فيديو إنجليزي وهيظهر هنا.', 'Nothing yet today. Watch a video in English and it shows up here.'],
    unlisted: ['وفيه {n} دقيقة من غير أسماء فيديوهات (قبل ما السجل يبدأ).', 'Plus {n} minutes without video names (from before the history began).'],
    forget: ['امسح من السجل', 'Remove from history'], forgetSure: ['متأكد؟ امسح', 'Sure? Remove'], otherWords: ['كلمات تانية', 'Other words'],
    prevDay: ['اليوم اللي قبله', 'Previous day'], nextDay: ['اليوم اللي بعده', 'Next day'], prevWeek: ['الأسبوع اللي قبله', 'Previous week'], nextWeek: ['الأسبوع اللي بعده', 'Next week'],
    videoUntitled: ['فيديو من غير اسم', 'Untitled video'],

    // levels
    myLevel: ['مستواي', 'My level'], yourLevel: ['مستواك', 'Your level'],
    levelMeans: ['الترجمة بتعلّم لك على الكلمات اللي أعلى من المستوى ده.', 'Captions point out words above this level.'],
    notTested: ['ده تقدير مبدئي. اعمل الاختبار (دقيقتين) عشان يبقى مستواك إنت.', 'This is a starting guess. Take the two-minute test to make it yours.'],
    takeTest: ['اختبر مستواك', 'Test my level'], testAgain: ['اختبر تاني', 'Test again'], inviteTest: ['اعرف مستواك في دقيقتين، والكلمات الجديدة هتتظبط عليه.', 'Find your level in two minutes; new words will follow it.'],
    roadTo: ['طريقك لـ {l}', 'Your road to {l}'], goalLevel: ['المستوى اللي عاوز توصله', 'Target level'],
    levelHave: ['معاك', 'yours'], levelHaveMore: ['معاك · اتأكدت من {k} · بتتعلم {l}', 'yours · {k} confirmed · {l} learning'],
    levelCount: ['اتعلمت {k} · بتتعلم {l} · من {n}', '{k} learned · {l} learning · of {n}'],
    lastTest: ['آخر اختبار:', 'Last test:'], nextWords: ['كلماتك الجاية من {l}', 'Your next {l} words'],
    addBatch: ['ضيف الـ{n} دول للمراجعة', 'Add these {n} to review'], preparing: ['بجهّز الكروت…', 'Preparing the cards…'],
    added: ['اتضافت {n} كلمات للمراجعة.', '{n} words added to review.'],
    noMeanings: ['ملقتش معاني للكلمات دي. ضيف مفتاح AI من الإعدادات.', 'No meanings found for these words. Add an AI key in settings.'],
    iKnow: ['عارفها', 'I know it'], levelDone: ['خلّصت كل كلمات المستوى ده.', 'You have every word of this level.'],
    listsCredit: ['القوايم: CEFR-J (Tono Laboratory, TUFS) · Octanove (CC BY-SA 4.0) · NGSL (CC BY-SA 4.0).', 'Word lists: CEFR-J (Tono Laboratory, TUFS) · Octanove (CC BY-SA 4.0) · NGSL (CC BY-SA 4.0).'],
    doYouKnow: ['تعرف معنى الكلمة دي؟', 'Do you know what this word means?'], knowYes: ['أيوه (2)', 'Yes (2)'], knowNo: ['لأ (1)', 'No (1)'],
    testRules: ['لو مش متأكد دوس لأ. فيه كلمات مخترعة، فالتخمين بينقّص.', 'If you are not sure, say no. Some words are made up, so guessing counts against you.'],
    yourResult: ['نتيجتك', 'Your result'], resultMeans: ['إنت عارف أغلب كلمات {l} واللي قبله. هنعلّم لك على اللي بعده.', 'You know most words up to {l}. Words above it will be pointed out.'],
    belowA1: ['لسه في أول A1. هنعلّم لك من بعد الكلمات الأساسية.', 'Still at the start of A1. Words past the basics will be pointed out.'],
    unsure: ['قلت "أيوه" على كلمات مخترعة كتير، فالنتيجة ممكن تبقى أعلى من الحقيقة. جرّب تاني.', 'You said yes to many made-up words, so this may be high. Try again.'],
    testLimits: ['تقدير تقريبي للكلمات اللي بتعرفها وهي مكتوبة، مش للاستماع ومش اختبار معتمد.', 'A rough estimate of the words you recognise in writing, not of listening, and not a certified test.'],
    seeWords: ['شوف كلماتك الجاية', 'See your next words'],
    fit_good: ['الفيديو ده مناسب ليك.', 'This video suits you.'], fit_stretch: ['تحدّي شوية.', 'A bit of a stretch.'], fit_hard: ['صعب دلوقتي.', 'Hard for now.'],

    // the habit
    habit: ['عادتك', 'Your habit'], goalLabel: ['هدف كل يوم', 'Daily goal'], ofGoalShort: ['من {g} دقيقة', 'of {g} min'],
    goalMet: ['كملت هدف النهارده.', 'Today’s goal is done.'], goalLeft: ['فاضل {n} دقيقة على هدف النهارده.', '{n} minutes left for today.'],
    strength: ['قوة العادة', 'Habit strength'],
    stage_0: ['بذرة', 'Seed'], stage_1: ['برعم', 'Sprout'], stage_2: ['بتكبر', 'Growing'], stage_3: ['قوية', 'Strong'], stage_4: ['متأصلة', 'Rooted'],
    toNext: ['كمّل هدفك كل يوم، وهتوصل لـ«{s}» بعد {n} يوم.', 'Reach your goal every day and you are “{s}” in {n} days.'], atTop: ['وصلت لأعلى مرحلة. حافظ عليها.', 'You are at the top stage. Keep it.'],
    goalStreak: ['يوم ورا بعض على الهدف', 'days in a row on goal'], bestStreak: ['أطول سلسلة', 'best run'], last30: ['يوم من آخر 30', 'of the last 30 days'],
    strength90: ['آخر 90 يوم', 'Last 90 days'],
    habitHow: ['يوم تكمّل فيه الهدف بيرفع الرقم، ويوم تفوّته بينزّله شوية بس، مبيرجعش للصفر. المعادلة هي بتاعة Loop Habit Tracker المفتوح المصدر.', 'A day on goal lifts the number; a missed day lowers it a little and never resets it. The formula is the one in the open-source Loop Habit Tracker.'],
    cardHabit: ['قوة العادة', 'habit strength'],

    // the day card
    cardTitle: ['كارت يومك', 'Your day card'], cardNote: ['دي بالظبط الصورة اللي هتتبعت. مفيش حاجة بتترفع لأي مكان.', 'This is exactly what gets shared. Nothing is uploaded anywhere.'],
    shape: ['المقاس', 'Size'], sh_post: ['بوست', 'Post'], sh_story: ['ستوري', 'Story'], sh_square: ['مربع', 'Square'],
    showVideos: ['أسماء الفيديوهات', 'Video titles'], showWords: ['الكلمات', 'Words'],
    saveImage: ['احفظ الصورة', 'Save image'], copyImage: ['انسخ الصورة', 'Copy image'], shareImage: ['شارك…', 'Share…'],
    imageSaved: ['اتحفظت في التنزيلات.', 'Saved to your downloads.'], imageCopied: ['اتنسخت. الزقها في أي مكان.', 'Copied. Paste it anywhere.'],
    cardMinutes: ['دقيقة إنجليزي', 'minutes of English'], cardStreak: ['{n} يوم ورا بعض', '{n} day streak'], cardWeek: ['آخر 7 أيام', 'Last 7 days'],
    cardVideos: ['اتفرّجت على', 'I watched'], cardWords: ['كلمات جديدة', 'New words'], cardMore: ['و{n} كمان', 'and {n} more'], cardFooter: ['بتعلّم إنجليزي من يوتيوب', 'Learning English from YouTube'],

    theme: ['الثيم', 'Theme'], appearance: ['المظهر', 'Appearance'],
    ap_auto: ['تلقائي', 'Auto'], ap_light: ['فاتح', 'Light'], ap_dark: ['غامق', 'Dark'],
    th_sage: ['مريمية', 'Sage'], th_ocean: ['بحر', 'Ocean'], th_lavender: ['لافندر', 'Lavender'], th_rose: ['وردي', 'Rose'], th_sand: ['رملي', 'Sand'],

    // sound
    taping: ['بسجّل الصوت للكروت…', 'Recording the sound for your cards…'], fromVideo: ['صوت من الفيديو', 'Sound from the video'],
    computerVoice: ['صوت الكمبيوتر (لسه مفيش تسجيل)', 'Computer voice (no recording yet)'],
    fromDictionary: ['نطق من القاموس (صوت بني آدم)', 'Dictionary recording (a real voice)'],
    voiceLabel: ['صوت الكمبيوتر للجمل', 'Computer voice for sentences'], voiceAuto: ['تلقائي', 'Automatic'],
    soundHint: ['اللي لسه من غير تسجيل: دوس "شوفها في الفيديو" وسيب الجملة تعدّي، وصوتها هيتسجّل لوحده. لو فاتتك، دوس على وقتها في النص جنب الفيديو.', 'No recording yet? Open "See it in the video" and let the sentence play; its sound is recorded by itself. If you miss it, click its time in the transcript.'],
    hearSentence: ['اسمع الجملة', 'Hear the sentence'],

    // flashcards and dashboard
    r1: ['تاني', 'Again'], r2: ['صعبة', 'Hard'], r3: ['كويس', 'Good'], r4: ['سهلة', 'Easy'],
    uM: ['د', 'm'], uH: ['س', 'h'], uD: ['ي', 'd'], uMo: ['ش', 'mo'], uY: ['سنة', 'y'],
    askMeaning: ['معناها إيه هنا؟', 'What does it mean here?'], askCloze: ['إيه الكلمة الناقصة؟', 'Which word is missing?'],
    askWord: ['معناها إيه؟', 'What does it mean?'],
    askListening: ['اسمع الجملة. فهمتها؟', 'Listen to the sentence. Did you get it?'], playAgain: ['اسمع تاني', 'Play again'],
    qNew: ['جديدة', 'New'], qLearning: ['بتتعلّم', 'Learning'], qReview: ['مراجعة', 'Review'],
    done: ['خلصت النهارده', 'Done for today'], doneCount: ['راجعت {n} كارت في الجلسة دي', 'You reviewed {n} cards this session'],
    showHint: ['مسطرة أو 1–4 من الكيبورد', 'Space, then 1–4 on the keyboard'],
    dueNow: ['كروت النهارده', 'cards today'], retentionStat: ['نسبة التذكّر', 'retention'], watchedTotal: ['ساعة مشاهدة', 'hours watched'],
    cardsByState: ['كروتك', 'Your cards'], young: ['صغيرة', 'Young'], mature: ['ثابتة', 'Mature'],
    reviews30: ['المراجعات في آخر 30 يوم', 'Reviews, last 30 days'], forecast14: ['المستحق في الـ14 يوم الجايين', 'Due in the next 14 days'],
    yearMap: ['نشاطك في السنة', 'Your year'], live: ['مباشر', 'Live'], noData: ['لسه مفيش بيانات', 'No data yet'],
    today: ['النهارده', 'Today'], dayActivity: ['{d}: {r} مراجعة، {s} كلمة، {m} دقيقة', '{d}: {r} reviews, {s} words, {m} min'],
    allStates: ['الكل', 'All'], backup: ['نسخة احتياطية', 'Back up'], restore: ['استرجاع', 'Restore'], restored: ['رجّعت {n} كلمة', 'Restored {n} words'],
    confirmDelete: ['امسح "{w}" وكروتها؟', 'Delete "{w}" and its cards?'], nextDue: ['ميعادها', 'Due'],
    flashcards: ['الكروت', 'Flashcards'], newPerDay: ['كروت جديدة في اليوم', 'New cards per day'], reviewsPerDay: ['أقصى مراجعات في اليوم', 'Maximum reviews per day'],
    retentionPref: ['نسبة التذكّر المطلوبة %', 'Desired retention %'], clozeCards: ['كروت أكمل الفراغ', 'Fill-the-gap cards'], listeningCards: ['كروت الاستماع', 'Listening cards'],
    savedOk: ['اتحفظ', 'Saved']
  };

  let lang = 'ar';
  WT.setLang = (value) => { lang = value === 'en' ? 'en' : 'ar'; };
  WT.lang = () => lang;
  WT.dir = () => (lang === 'ar' ? 'rtl' : 'ltr');
  WT.t = (key, vars = {}) => {
    const text = strings[key]?.[lang === 'ar' ? 0 : 1] ?? key;
    return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '');
  };
  WT.stringKeys = () => Object.keys(strings);
})();
