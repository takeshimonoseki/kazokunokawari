document.addEventListener("DOMContentLoaded", () => {
  const loadedAt = Date.now();
  const submittingForms = new WeakSet();
  const requestForm = document.getElementById("form-request");
  const partnerForm = document.getElementById("form-partner");
  const formConfig = window.KAZOKU_FORM_CONFIG || {};
  const gasWebAppUrl = formConfig.gasWebAppUrl || "";
  // 受付休止中は true。再開するときは false にするだけで、フォームが元どおり送れるようになる
  const FORMS_PAUSED = false;
  // 受付先（GAS）が直るまで、フォームの代わりにLINEでの相談を案内する（直ったら false に戻す）
  const FORMS_LINE_ONLY = false;

  const getSubmitElements = (formElement) => {
    const submitBtn = formElement.querySelector('button[type="submit"]');
    const btnText = submitBtn?.querySelector("span") || submitBtn;
    return {
      submitBtn,
      btnText,
      originalText: btnText?.textContent || "",
    };
  };

  const setSubmitting = (submitBtn, btnText, isSubmitting, originalText) => {
    if (!submitBtn || !btnText) return;
    submitBtn.disabled = isSubmitting;
    submitBtn.classList.toggle("opacity-75", isSubmitting);
    submitBtn.classList.toggle("cursor-not-allowed", isSubmitting);
    btnText.textContent = isSubmitting ? "送信中..." : originalText;
  };

  const showError = (message) => {
    alert(message);
  };

  // 公式LINEのトークを、依頼内容が入った状態で開く（お客さんは送信を押すだけ）
  const LINE_BASIC_ID = "@170jythn";
  const LINE_FRIEND_URL = "https://lin.ee/9wP0eOt";
  const buildLineMessageUrl = (text) => {
    const trimmed = text.length > 900 ? text.slice(0, 900) + "…" : text;
    return "https://line.me/R/oaMessage/" + encodeURIComponent(LINE_BASIC_ID) + "/?" + encodeURIComponent(trimmed);
  };
  const buildLineTextFromPayload = (payload) => {
    const rows = [
      payload.formType === "partner" ? "【家族の代わり】サポーター登録希望です" : "【家族の代わり】ご相談です",
      ["お名前", payload["お名前"]],
      ["電話", payload["電話番号"]],
      ["メール", payload["メールアドレス"]],
      ["希望サービス", payload["希望サービス"]],
      ["エリア", payload["訪問エリア"]],
      ["場所", payload["詳しい訪問場所"]],
      ["概算", payload["シミュレーター概算"]],
      ["追加", payload["オプション"]],
      ["内容", payload["希望内容"]],
      ["備考", payload["備考"]],
    ];
    return rows
      .map((r) => (Array.isArray(r) ? (r[1] ? r[0] + "：" + r[1] : "") : r))
      .filter(Boolean)
      .join("\n");
  };
  const showLineFallback = (formElement, payload) => {
    const old = formElement.querySelector("[data-line-fallback]");
    if (old) old.remove();
    const box = document.createElement("div");
    box.setAttribute("data-line-fallback", "");
    box.setAttribute("role", "alert");
    box.className = "bg-white border-2 border-[#06C755] rounded-2xl p-5 text-left";
    box.innerHTML =
      '<p class="font-black text-lg text-slate-800 mb-2">送信できませんでした。LINEで送れます</p>' +
      '<p class="text-sm font-bold text-slate-700 leading-relaxed mb-4">下のボタンを押すと、入力した内容が入った状態でLINEが開きます。そのまま送信を押してください。</p>' +
      '<a data-line-send target="_blank" rel="noopener noreferrer" class="inline-block bg-[#06C755] text-white font-black px-5 py-3 rounded-xl hover:bg-[#05b34c] transition">LINEで送る</a>' +
      '<p class="mt-3 text-xs font-bold text-slate-500">パソコンで開いた場合は、表示されるQRコードをスマホで読み取ってください。うまく開かないときは <a class="underline" target="_blank" rel="noopener noreferrer" href="' + LINE_FRIEND_URL + '">こちらから友だち追加</a> して送ってください。</p>';
    box.querySelector("[data-line-send]").href = buildLineMessageUrl(buildLineTextFromPayload(payload));
    formElement.appendChild(box);
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const getFormValues = (formElement) => {
    const formData = new FormData(formElement);
    const values = Object.fromEntries(formData.entries());
    values.preferredService = formData.getAll("preferredService").join(", ");
    values.options = formData.getAll("options").join(", ");
    values.skills = [...formData.getAll("skills"), values.skillsOther || ""].filter(Boolean).join("、");
    return values;
  };

  const buildRequestPayload = (values) => {
    const visitArea = [values.areaPref, values.areaCity].filter(Boolean).join(" ");
    const selectedService = values.preferredService || values.selectedItems || values.plan || "その他・個別相談";
    const sourcePage = `${window.location.pathname}${window.location.search}`;

    return {
      受付種別: "相談",
      お名前: values.name || "",
      電話番号: values.phone || "",
      メールアドレス: values.email || "",
      希望連絡方法: values.preferredContactMethod || "",
      希望サービス: selectedService,
      訪問エリア: visitArea || "",
      詳しい訪問場所: values.specificAddress || "",
      訪問場所調整: values.totalKm || "",
      シミュレーター概算: values.estimatedTotal || "",
      オプション: values.options || values.selectedItems || "",
      希望内容: values.notes || "",
      購入品の有無: values.hasPurchaseItems || "",
      購入予定額・予算上限: values.purchaseBudget || "",
      備考: values.remarks || "",
      流入元ページ: sourcePage,
      sourcePage,
      formType: "request",
      source_site: "kazokunokawari",
      timestamp: new Date().toISOString(),
      areaPref: values.areaPref || "",
      areaCity: values.areaCity || "",
      plan: values.plan || "",
      selectedItems: values.selectedItems || "",
      totalKm: values.totalKm || "",
      urgency: values.urgency || "",
      breakdownJSON: values.breakdownJSON || "",
      estimatedTotal: values.estimatedTotal || "",
    };
  };

  const buildPartnerPayload = (values) => ({
    受付種別: "相談",
    お名前: values.name || "",
    電話番号: values.phone || "",
    メールアドレス: values.email || "",
    希望連絡方法: values.lineId ? "LINE" : "電話",
    希望サービス: "パートナー登録",
    訪問エリア: values.area || "",
    詳しい訪問場所: "",
    希望内容: values.skills ? "できること：" + values.skills : "パートナー登録",
    備考: values.lineId ? "LINE ID：" + values.lineId : "",
    流入元ページ: `${window.location.pathname}${window.location.search}`,
    sourcePage: `${window.location.pathname}${window.location.search}`,
    formType: "partner",
    source_site: "kazokunokawari",
    timestamp: new Date().toISOString(),
  });

  const buildPayload = (formElement) => {
    const values = getFormValues(formElement);
    return formElement.id === "form-request"
      ? buildRequestPayload(values)
      : buildPartnerPayload(values);
  };

  const handleFormSubmit = async (event, formElement) => {
    event.preventDefault();

    if (formElement.id === "form-partner" && !formElement.querySelector('input[name="skills"]:checked') && !(formElement.querySelector('input[name="skillsOther"]')?.value || "").trim()) {
      showError("「できること」を1つ以上選んでください。");
      return;
    }

    if (FORMS_PAUSED) {
      showError("ただいま新規の受付を休止しているため、送信できません。再開はこのページとLINEでお知らせします。");
      return;
    }

    if (FORMS_LINE_ONLY) {
      showError("いまはLINEでご相談を受け付けています。下の緑のボタンからLINEで送ってください。");
      return;
    }

    const { submitBtn, btnText, originalText } = getSubmitElements(formElement);

    if (!gasWebAppUrl) {
      showError("現在、フォーム送信は準備中です。今しばらくお待ちください。");
      return;
    }

    if (submittingForms.has(formElement)) {
      return;
    }

    if (Date.now() - loadedAt < 3000) {
      showError("送信が早すぎます。内容を再度確認してください。");
      return;
    }

    const honeypot = formElement.querySelector('input[name="website"]');
    if (honeypot && honeypot.value !== "") {
      return;
    }

    const payload = buildPayload(formElement);
    const serializedPayload = JSON.stringify(payload);

    if (serializedPayload.length > 5000) {
      showError("入力文字数が多すぎます。");
      return;
    }

    submittingForms.add(formElement);
    setSubmitting(submitBtn, btnText, true, originalText);

    try {
      // 受付先の返事を読んで、本当に受け付けたときだけ「完了」にする
      const response = await fetch(gasWebAppUrl, {
        method: "POST",
        credentials: "omit",
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
        },
        body: serializedPayload,
      });
      const result = await response.json();
      if (!result || result.ok !== true) {
        throw new Error((result && result.message) || "受付できませんでした");
      }

      window.location.href = `thanks.html?type=${payload.formType}`;
    } catch (error) {
      console.error("Form submit failed:", error);
      showLineFallback(formElement, payload);
      submittingForms.delete(formElement);
      setSubmitting(submitBtn, btnText, false, originalText);
    }
  };

  // 受付休止中：フォームの上にお知らせを出し、送信ボタンを押せなくする
  const showPausedNotice = (formElement) => {
    if (!formElement) return;
    const notice = document.createElement("div");
    notice.setAttribute("role", "status");
    notice.className = "bg-amber-50 border-2 border-amber-300 rounded-2xl p-5 text-left";
    notice.innerHTML =
      '<p class="font-black text-lg text-amber-900 mb-2">ただいま新規の受付を休止しているため、このフォームは送信できません</p>' +
      '<p class="text-sm font-bold text-amber-900 leading-relaxed mb-4">受付の再開は、このページとLINEでお知らせします。気になることがあれば、LINEで気軽に送ってください（ひとりで動いているので、できることは限られます）。</p>' +
      '<a href="https://lin.ee/9wP0eOt" target="_blank" rel="noopener noreferrer" class="inline-block bg-[#06C755] text-white font-black px-5 py-3 rounded-xl hover:bg-[#05b34c] transition">LINEで再開のお知らせを受け取る</a>';
    formElement.insertBefore(notice, formElement.firstChild);

    const { submitBtn, btnText } = getSubmitElements(formElement);
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.classList.add("opacity-60", "cursor-not-allowed");
      if (btnText) btnText.textContent = "受付休止中のため送信できません";
    }
  };

  // LINE受付中：フォームの入力欄を隠し、LINEで送る案内を出す
  const LINE_URL = "https://lin.ee/9wP0eOt";
  const buildSimSummary = () => {
    const pick = (id) => {
      const el = document.getElementById(id);
      return el ? el.textContent.trim() : "";
    };
    const details = document.querySelectorAll("#form-sim-box [data-form-sim-detail]");
    const used = Array.from(details).some((el) => !el.classList.contains("hidden"));
    const lines = ["【家族の代わり】のご相談です"];
    if (used) {
      lines.push("メニュー：" + pick("form-sim-plan"));
      lines.push("エリア：" + pick("form-sim-area"));
      lines.push("場所：" + pick("form-sim-km"));
      lines.push("追加：" + pick("form-sim-items"));
      lines.push("概算：" + pick("form-sim-total"));
    }
    lines.push("希望日：");
    lines.push("ご相談内容：");
    return lines.join("\n");
  };

  const showLineOnly = (formElement, isPartner) => {
    if (!formElement) return;
    Array.from(formElement.children).forEach((child) => {
      if (child.id !== "form-sim-box") child.classList.add("hidden");
    });
    const box = document.createElement("div");
    box.setAttribute("role", "status");
    box.className = "bg-white border-2 border-[#06C755] rounded-2xl p-5 text-left";
    if (isPartner) {
      box.innerHTML =
        '<p class="font-black text-lg text-slate-800 mb-2">サポーター登録は、いまLINEで受け付けています</p>' +
        '<p class="text-sm font-bold text-slate-700 leading-relaxed mb-4">LINEで友だち追加をして、「サポーター登録希望」と、お名前・お住まいの市町村・できることを送ってください。</p>' +
        '<a href="' + LINE_URL + '" target="_blank" rel="noopener noreferrer" class="inline-block bg-[#06C755] text-white font-black px-5 py-3 rounded-xl hover:bg-[#05b34c] transition">LINEで登録の連絡をする</a>';
    } else {
      box.innerHTML =
        '<p class="font-black text-lg text-slate-800 mb-2">ご依頼・ご相談は、いまLINEで受け付けています</p>' +
        '<ol class="text-sm font-bold text-slate-700 leading-relaxed mb-4 list-decimal pl-5 space-y-1">' +
        '<li>「内容をコピー」を押します（料金シミュレーターで選んだ内容が入ります）</li>' +
        '<li>緑のボタンでLINEを開き、そのまま貼り付けて送ってください</li>' +
        '</ol>' +
        '<div class="flex flex-col sm:flex-row gap-3">' +
        '<button type="button" data-line-copy class="bg-slate-800 text-white font-black px-5 py-3 rounded-xl hover:bg-slate-700 transition">内容をコピー</button>' +
        '<a href="' + LINE_URL + '" target="_blank" rel="noopener noreferrer" class="text-center bg-[#06C755] text-white font-black px-5 py-3 rounded-xl hover:bg-[#05b34c] transition">LINEで相談する</a>' +
        '</div>' +
        '<p data-line-copy-msg class="hidden mt-3 text-sm font-bold text-teal-700">コピーしました。LINEに貼り付けて送ってください。</p>' +
        '<p class="mt-3 text-xs font-bold text-slate-500">相談・お見積もりは無料です。内容を確認してから、LINEでお返事します。</p>';
      const copyBtn = box.querySelector("[data-line-copy]");
      const copyMsg = box.querySelector("[data-line-copy-msg]");
      copyBtn.addEventListener("click", async () => {
        const text = buildSimSummary();
        try {
          await navigator.clipboard.writeText(text);
        } catch (e) {
          window.prompt("この文章をコピーしてLINEに貼り付けてください", text);
        }
        copyMsg.classList.remove("hidden");
      });
    }
    formElement.appendChild(box);
  };

  if (FORMS_PAUSED) {
    showPausedNotice(requestForm);
    showPausedNotice(partnerForm);
  } else if (FORMS_LINE_ONLY) {
    showLineOnly(requestForm, false);
    showLineOnly(partnerForm, true);
  }

  if (requestForm) {
    requestForm.addEventListener("submit", (event) => {
      handleFormSubmit(event, requestForm);
    });
  }

  if (partnerForm) {
    partnerForm.addEventListener("submit", (event) => {
      handleFormSubmit(event, partnerForm);
    });
  }
});
