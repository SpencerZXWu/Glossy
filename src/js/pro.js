(function (Glossy) {
  function mount({ overview, editor, management, group, workspace, glossary, navigate, profilesNav, setProfiles }) {
    let profiles = false;
    let compare = false;
    let ai = false;
    let documents = false;
    let installed = false, busy = false, confirming = false, message = "";
    const node = (tag, parent, cls = "") => {
      const el = document.createElement(tag);
      el.className = cls;
      if (tag === "button") el.type = "button";
      parent.append(el);
      return el;
    };
    const hero = node("div", overview, "pro-hero");
    const title = node("h2", hero);
    const intro = node("p", hero);
    const benefits = node("ul", overview, "pro-guide pro-benefits");
    const benefitRows = Array.from({ length: 5 }, () => node("li", benefits));
    const guideHeading = node("h3", overview);
    const guide = node("ol", overview, "pro-guide");
    const steps = Array.from({ length: 3 }, () => node("li", guide));
    const actions = node("div", hero, "demo-actions");
    const purchase = node("button", actions, "ghost proBuy proPurchase");
    const install = node("button", actions, "ghost");
    const download = node("button", actions, "ghost");
    const retry = node("button", actions, "ghost");
    const open = node("button", actions, "ghost");
    const backup = node("button", actions, "ghost");
    const overviewStatus = node("p", overview, "hint");
    const manageTitle = node("h2", management);
    const manageHint = node("p", management, "hint");
    const manageActions = node("div", management, "demo-actions");
    const update = node("button", manageActions, "ghost");
    const remove = node("button", manageActions, "ghost");
    const manageStatus = node("p", management, "hint");
    for (const line of [overviewStatus, manageStatus]) line.setAttribute("role", "status");

    function draw() {
      const zh = Glossy.i18n.language() === "zh";
      const t = (cn, en) => zh ? cn : en;
      title.replaceChildren(document.createTextNode("Glossy "), Object.assign(document.createElement("span"), { textContent: "Pro" }));
      overview.setAttribute("data-installed", String(installed));
      benefits.hidden = guideHeading.hidden = guide.hidden = download.hidden = purchase.hidden = installed;
      intro.textContent = installed ? t("本地权益已激活", "Local tools activated") : t("一次购买，永久使用本地功能。首次激活赠送大模型文本 10 万字符、文档 5 万字符，两台设备共享。", "Keep the local tools permanently. Activation includes 100,000 text and 50,000 document characters once, shared by two devices.");
      [
        t("专业术语库 · 固定译法、保留原文与词库导入导出", "Terminology · Fixed translations, preserved terms and library import/export"),
        t("应用专属配置 · 按应用使用不同语言、引擎与词库", "App profiles · Per-app languages, engines and libraries"),
        t("多服务对比 · 并排查看不同引擎的译文", "Compare services · View translations side by side"),
        t("大模型翻译 · 使用百度或自备 AI 调整风格和上下文", "LLM translation · Use Baidu or your own AI service for style and context"),
        t("文档翻译 · 统计字数后确认翻译，在浏览器中下载译文", "Document translation · Check the character count, translate and download in your browser"),
      ].forEach((copy, i) => {
        const [name, detail] = copy.split(" · ");
        const caption = document.createElement("strong");
        caption.textContent = name;
        const description = document.createElement("span");
        description.textContent = detail;
        benefitRows[i].replaceChildren(caption, description);
      });
      guideHeading.textContent = t("安装指南", "Installation");
      [
        t("先安装最新正式版 Glossy（5.5.0 或以上）。在爱发电购买后，查看订单回复中的网盘链接和独立激活码。", "Install the latest stable Glossy (5.5.0 or later). Check your Afdian order messages for the download link and activation code."),
        t("下载并解压 Glossy-Pro.zip，点击「安装扩展包」，选择 .glossypack 文件。扩展包与主程序版本号可以不同。", "Extract Glossy-Pro.zip, click Install pack and select the .glossypack file. Pack and app versions can differ."),
        t("本地功能安装后即可使用。要启用赠送额度，请联网后在「个人云端额度」输入 PRO- 开头的激活码。", "Local tools are ready after installation. Go online and enter your PRO- code under Cloud credits to activate the included allowance."),
      ].forEach((copy, i) => { steps[i].textContent = copy; });
      download.textContent = t("下载最新版 Glossy ↗", "Download latest Glossy ↗");
      purchase.textContent = t("购买 Glossy Pro ↗", "Buy Glossy Pro ↗");
      install.textContent = t("安装扩展包", "Install pack");
      open.textContent = t("打开 Pro 工作区", "Open Pro workspace");
      backup.textContent = t("导出已有词库", "Export saved libraries");
      manageTitle.textContent = t("扩展管理", "Manage extension");
      manageHint.textContent = t("更新或移除扩展后，已保存的词库仍可继续备份。", "Saved libraries can still be backed up after updating or removing the pack.");
      update.textContent = t("更新扩展", "Update pack");
      remove.textContent = confirming ? t("确认移除", "Confirm removal") : t("移除扩展", "Remove pack");
      editor.hidden = management.hidden = group.hidden = workspace.hidden = !installed;
      profilesNav.hidden = !installed || !profiles;
      document.getElementById("proCompareNav").hidden = !installed || !compare;
      document.getElementById("proAiNav").hidden = !installed || !ai;
      document.getElementById("proDocumentNav").hidden = !installed || !documents;
      Glossy.credit?.render(installed && ai);
      setProfiles(installed && profiles);
      retry.textContent = t("重新检查扩展", "Check pack again");
      retry.hidden = !["failed", "signature", "read"].includes(message);
      retry.disabled = busy;
      install.hidden = installed;
      open.hidden = !installed;
      backup.hidden = installed || !glossary()?.libraries?.length;
      for (const button of [install, update, remove, backup]) button.disabled = busy;
      const status = busy ? t("正在检查…", "Checking…") : ({
        signature: t("无法验证扩展包。请选择兼容的官方扩展。", "Could not verify this pack. Choose a compatible official pack."),
        read: t("暂时无法读取扩展。请重新检查，无需重新下载。", "Could not read the pack. Check again without downloading it."),
        browser: t("无法打开爱发电商品页，请检查默认浏览器设置。", "Could not open Afdian. Check your default browser settings."),
        failed: t("操作未完成，请检查文件权限后重试。", "Could not complete the operation. Check file permissions and retry."),
        confirm: t("请先保存词库修改。再次点击确认移除。", "Save your edits first. Click again to remove."),
        removed: t("已移除扩展，保留已保存的词库。", "Pack removed. Saved libraries were kept."),
        installed: t("已安装并验证扩展。", "Pack installed and verified."),
      })[message] || "";
      for (const line of [overviewStatus, manageStatus]) {
        line.textContent = status;
        line.hidden = !status;
      }
    }
    async function run(task) {
      if (pending) await pending;
      if (busy) return;
      busy = true; confirming = false; message = ""; draw();
      try { await task(); }
      catch (error) { message = String(error).includes("signature") ? "signature" : "failed"; }
      finally { busy = false; draw(); }
    }
    async function installPack() {
      if (await Glossy.invoke("pro_install")) {
        await readCapabilities();
        if (!installed) throw new Error("read");
        message = "installed"; draw(); navigate("pro");
      }
    }
    download.onclick = () => run(() => Glossy.invoke("open_releases_page"));
    purchase.onclick = async () => {
      try { await Glossy.invoke("open_project", { sponsor: false, pro: true }); }
      catch { message = "browser"; draw(); }
    };
    install.onclick = update.onclick = () => run(installPack);
    open.onclick = () => navigate("glossary");
    remove.onclick = () => {
      if (!confirming) { confirming = true; message = "confirm"; draw(); return; }
      run(async () => {
        await Glossy.invoke("pro_remove");
        installed = profiles = compare = ai = documents = false;
        message = "removed"; navigate("pro");
      });
    };
    backup.onclick = () => run(() => Glossy.invoke("glossary_export", { glossary: glossary() }));
    let pending = null;
    async function readCapabilities() {
      for (const delay of [0, 150, 450, 900]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        try {
          const level = await Glossy.invoke("pro_workspace");
          if (level !== null && (!Number.isInteger(level) || level < 0)) throw new Error("read");
          installed = level !== null;
          profiles = level >= 1;
          compare = level >= 2;
          ai = level >= 3;
          documents = level >= 4;
          return;
        } catch (error) {
          if (String(error).includes("signature") || delay === 900) throw error;
        }
      }
    }
    function refresh() {
      if (pending) return pending;
      if (busy || confirming) return;
      pending = readCapabilities().then(() => {
        if (["failed", "signature", "read"].includes(message)) message = "";
      }).catch(error => {
        if (String(error).includes("signature")) {
          installed = profiles = compare = ai = documents = false;
          message = "signature";
        } else {
          message = "read";
        }
      }).finally(() => {
        pending = null;
        draw();
      });
      return pending;
    }
    retry.onclick = refresh;
    draw();
    return { relabel: draw, installed: () => installed, refresh };
  }
  Glossy.pro = { mount };
})(window.Glossy);

