// ご依頼フォーム：電話番号かメールアドレスのどちらか1つが入っていれば送れるようにする
// （送信の中身は forms.js。ここは「必須」の付け外しだけ）
(() => {
  function init() {
    const fields = Array.from(document.querySelectorAll("#form-request [data-contact-one]"));
    if (fields.length < 2) return;
    const update = () => {
      const anyFilled = fields.some((field) => field.value.trim() !== "");
      fields.forEach((field) => {
        field.required = !anyFilled || field.value.trim() !== "";
      });
    };
    fields.forEach((field) => field.addEventListener("input", update));
    update();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
