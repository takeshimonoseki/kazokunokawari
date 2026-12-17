// 料金シミュレーター（家族の代わり）
// 料金の数字は index.html の data-price などから読みます。料金を変えるときは index.html と pricing.html の両方を直してください。
// 概算はフォームへ自動反映せず、「この内容で依頼する」を押したときだけ渡します（フォーム送信の中身は forms.js）。
// メニュー（sim-menu）を選ぶと、そのメニューの内容と追加だけを表示します。表示の対象は data-menu（"all" はどのメニューでも表示）。

(() => {
  const BASE_ACTUAL_COSTS = ["購入品そのものの代金", "高速道路代", "駐車場代", "特殊な消耗品", "自治体処理券", "家電リサイクル料金", "許可業者費用"];

  function yen(amount, suffix = "円〜") {
    return `${Number(amount || 0).toLocaleString()}${suffix}`;
  }

  function signedYen(amount) {
    if (amount === 0) return "0円";
    return `${amount > 0 ? "+" : "-"}${Math.abs(amount).toLocaleString()}円`;
  }

  function setText(selector, text, all = false) {
    const els = all ? document.querySelectorAll(selector) : [document.querySelector(selector)];
    els.forEach((el) => {
      if (el) el.textContent = text;
    });
  }

  function init() {
    const section = document.getElementById("simulator");
    if (!section) return;

    const menuRadios = Array.from(document.querySelectorAll('input[name="sim-menu"]'));
    const serviceRadios = Array.from(document.querySelectorAll('input[name="sim-service"]'));
    const optionCheckboxes = Array.from(document.querySelectorAll('input[name="sim-option"]'));
    const visitAreaSelect = document.getElementById("sim-visit-area");
    const visitPlaceInput = document.getElementById("sim-visit-place");
    const mobileBar = document.querySelector(".sim-mobile-bar");
    const consultBtns = document.querySelectorAll("#sim-to-request-form, #sim-to-request-form-side, #sim-to-request-form-mobile");
    let latestEstimate = null;

    // 選んだメニューに合う内容・追加だけを見せる。隠れた選択は外す
    function applyMenu() {
      const menu = menuRadios.find((radio) => radio.checked)?.value;
      if (!menu) return;
      section.querySelectorAll("[data-menu]").forEach((el) => {
        const menus = (el.dataset.menu || "").split(" ");
        const show = menus.includes("all") || menus.includes(menu);
        const box = el.matches("input") ? el.closest("label") : el;
        box?.classList.toggle("hidden", !show);
        if (!show && el.matches("input")) el.checked = false;
      });
      if (!serviceRadios.some((radio) => radio.checked)) {
        const first = serviceRadios.find((radio) => radio.dataset.menu?.split(" ").includes(menu));
        if (first) first.checked = true;
      }
    }

    function calculate() {
      const service = serviceRadios.find((radio) => radio.checked);
      const servicePrice = Number(service?.dataset.price || 0);
      const serviceIndividual = service?.dataset.individual === "true";
      const serviceText = service?.value || "未選択";

      const areaOption = visitAreaSelect?.selectedOptions?.[0];
      const visitArea = areaOption?.value || "下関市内・近隣エリア";
      const visitAreaPrice = Number(areaOption?.dataset.price || 0);
      const visitAreaIndividual = areaOption?.dataset.individual === "true";
      const visitAreaDescription = areaOption?.dataset.description || "";
      const visitAdjustmentText = areaOption?.dataset.display || "基本料金内";
      const visitPlace = visitPlaceInput?.value.trim() || "未入力";

      let optionTotal = 0;
      const options = [];
      const actualCosts = new Set(BASE_ACTUAL_COSTS);
      optionCheckboxes.forEach((checkbox) => {
        if (!checkbox.checked) return;
        options.push(checkbox.value);
        if (checkbox.dataset.type !== "actual_cost") optionTotal += Number(checkbox.dataset.price || 0);
        (checkbox.dataset.actual || "").split("/").map((item) => item.trim()).filter(Boolean).forEach((item) => actualCosts.add(item));
      });

      const baseTotal = Math.max(servicePrice + optionTotal, 0);
      const total = baseTotal + (visitAreaIndividual ? 0 : visitAreaPrice);
      let totalText;
      if (serviceIndividual) {
        totalText = service?.dataset.display || "個別見積もり";
      } else if (visitAreaIndividual) {
        totalText = `${yen(baseTotal)}＋移動は個別見積もり`;
      } else {
        totalText = yen(total);
      }

      latestEstimate = {
        menu: menuRadios.find((radio) => radio.checked)?.value || "",
        individual: serviceIndividual || visitAreaIndividual,
        total,
        totalText,
        service: serviceText,
        servicePriceText: serviceIndividual ? (service?.dataset.display || "個別見積もり") : yen(servicePrice),
        area: visitArea,
        areaPriceText: visitAdjustmentText,
        visitArea,
        visitPlace,
        visitAdjustmentText,
        options,
        optionPriceText: signedYen(optionTotal),
        actualCosts: Array.from(actualCosts),
      };

      setText("[data-sim-total-text]", totalText, true);
      setText("[data-sim-selected-summary]", `${serviceText} / ${visitArea}`);
      setText("[data-sim-service-name]", serviceText);
      setText("[data-sim-service-price]", latestEstimate.servicePriceText);
      setText("[data-sim-option-price]", latestEstimate.optionPriceText);
      setText("[data-sim-area-price]", visitAdjustmentText);
      setText("[data-sim-visit-area-description]", visitAreaDescription);
      setText("[data-sim-visit-area]", visitArea, true);
      setText("[data-sim-visit-place]", visitPlace, true);
      setText("[data-sim-visit-adjustment]", `訪問場所調整：${visitAdjustmentText}`, true);
      setText("[data-sim-mobile-visit-adjustment]", `訪問場所調整 ${visitAdjustmentText}`, true);
      setText("[data-sim-actual-costs]", latestEstimate.actualCosts.join(" / "));
      return latestEstimate;
    }

    function applyEstimateToForm() {
      const estimate = calculate();
      const byId = (id) => document.getElementById(id);

      byId("form-sim-box")?.classList.add("border-orange-300");
      setText("#form-sim-title", "シミュレーター概算");
      byId("form-sim-empty")?.classList.add("hidden");
      document.querySelectorAll("[data-form-sim-detail]").forEach((el) => el.classList.remove("hidden"));
      byId("form-sim-note")?.classList.remove("hidden");
      setText("#form-sim-plan", estimate.service);
      setText("#form-sim-area", estimate.visitArea);
      setText("#form-sim-km", estimate.visitPlace);
      setText("#form-sim-items", estimate.options.join(" / ") || "なし");
      setText("#form-sim-total", estimate.totalText);
      setText("#form-sim-visit-adjustment", estimate.visitAdjustmentText);

      // スプレッドシートへ送る隠し項目（名前と中身の形は今までと同じ）
      const setValue = (id, value) => {
        const el = byId(id);
        if (el) el.value = value;
      };
      setValue("hidden-plan", estimate.service);
      setValue("hidden-selectedItems", estimate.options.join(", "));
      setValue("hidden-totalKm", estimate.visitPlace);
      setValue("hidden-estimatedTotal", estimate.totalText);
      setValue("hidden-breakdownJSON", JSON.stringify(estimate));
    }

    // スマホ：シミュレーターを見ている間だけ、画面下に合計を出す
    function updateMobileBar() {
      if (!mobileBar) return;
      const rect = section.getBoundingClientRect();
      const inView = rect.top < window.innerHeight - 80 && rect.bottom > 160;
      mobileBar.classList.toggle("is-visible", inView);
    }

    menuRadios.forEach((radio) => radio.addEventListener("change", () => { applyMenu(); calculate(); }));
    serviceRadios.forEach((radio) => radio.addEventListener("change", calculate));
    optionCheckboxes.forEach((checkbox) => checkbox.addEventListener("change", calculate));
    visitAreaSelect?.addEventListener("change", calculate);
    visitPlaceInput?.addEventListener("input", calculate);
    consultBtns.forEach((btn) => btn.addEventListener("click", applyEstimateToForm));
    window.addEventListener("scroll", updateMobileBar, { passive: true });
    window.addEventListener("resize", updateMobileBar);
    // ブラウザの「戻る」で選択が復元されたときも合計を合わせる
    window.addEventListener("pageshow", () => { applyMenu(); calculate(); });

    applyMenu();
    calculate();
    updateMobileBar();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
