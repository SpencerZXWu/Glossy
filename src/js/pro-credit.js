(function (Glossy) {
  const t = (zh,en) => Glossy.i18n.language() === "zh" ? zh : en;
  const $ = id => document.getElementById(id);
  let enabled = false, busy = false, balance = null, message = "", confirming = false;
  function explanation(code) {
    const errors = {
      license: t("请在 Glossy Pro 页激活云端额度。已激活过的用户请核对原激活码。","Activate cloud credits in Glossy Pro using your original code."),
      frozen: t("云端服务已暂停，请联系作者。本地功能仍可使用。","Cloud access suspended. Contact support. Local tools still work."),
      seats: t("已绑定两台设备，请先在旧设备解绑。无法访问旧设备时，请通过爱发电联系作者。","Two devices linked. Unlink an old device first."),
      balance: t("个人余额不足，请在 Glossy Pro 页兑换充值码。","Not enough credits. Redeem a top-up in Glossy Pro."),
      voucher: t("充值码无效或已经使用。","Invalid or already redeemed top-up."),
      daily: t("已超出今日剩余额度。请缩短内容，或在北京时间零点后再试。","Exceeds today's allowance. Shorten the input or retry after midnight in China."),
      busy: t("已有任务在进行，请稍后重试。","Tasks in progress. Try again shortly."),
      storage: t("无法读取或保存本机授权，请检查 Windows 账户和数据目录权限。","Check your Windows account and local data folder permissions."),
      pack: t("请先安装支持大模型翻译的 Pro 扩展。","Install a Pro pack with LLM support first."),
      offline: t("请关闭全局离线模式后重试，离线时仍可使用本地功能。","Cloud actions are unavailable in offline mode."),
    };
    return errors[String(code).replace(/^credit\./,"")];
  }
  let expanded=false;
  function renderHistory() {
    if (!balance) return;
    const filter=$("creditKind");
    $("creditKindLabel").textContent=t("明细类型","Activity type");
    const kinds=[t("全部","All"),t("大模型文本","LLM text"),t("文档翻译","Documents")];
    Array.from(filter.options || []).forEach((option,i)=>option.textContent=kinds[i]);
    const recent=Array.isArray(balance.history)?balance.history.slice(0,30):[];
    const events=recent.filter(item=>!filter.value || filter.value==="all" || filter.value===item.kind);
    $("creditHistoryTitle").textContent=t("额度明细","Credit activity");
    $("creditHistoryCount").textContent=t("最近 30 笔 · 北京时间","Last 30 entries · Beijing time");
    $("creditEmpty").hidden=events.length>0;
    $("creditEmpty").textContent=balance.history===undefined
      ? t("当前服务尚未提供明细。","Activity is unavailable on this server.")
      : t("暂无记录。翻译扣减、退回和充值会显示在这里。","Translations, refunds and top-ups will appear here.");
    const labels={debit:t("扣减","Used"),refund:t("退回","Refund"),redeem:t("充值","Top-up")};
    const dateFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
    const list=$("creditRows");
    list.replaceChildren();
    for(const item of events.slice(0,expanded?30:4)){
      const row=document.createElement("li");
      const title=document.createElement("span");
      const date=document.createElement("time");
      const amount=document.createElement("strong");
      title.textContent=(item.kind==="doc"?t("文档","Documents"):t("文本","Text"))+" · "+labels[item.event];
      date.textContent=dateFmt.format(new Date(item.time*1000));
      amount.textContent=(item.delta>0?"+":"")+item.delta.toLocaleString("en-US")+t(" 字"," chars");
      if(item.delta>0) amount.className="credit-added";
      if(item.kind==="doc" && item.event==="debit" && item.job){
        const button=Glossy.documentAction?.(item.job);
        if(button)title.append(button);
      }
      row.append(title,date,amount);
      list.append(row);
    }
    if(recent.length && !events.length) $("creditEmpty").textContent=t("最近 30 笔中没有此类记录。","No matching entries in the last 30.");
    $("creditMore").hidden=events.length<=4;
    $("creditMore").textContent=expanded?t("收起","Show less"):t("查看全部","Show all");
    $("creditMore").setAttribute("aria-expanded",String(expanded));
  }
  $("creditKind").onchange=()=>{expanded=false;renderHistory();};
  $("creditMore").onclick=()=>{expanded=!expanded;renderHistory();};
  function render(available = enabled) {
    enabled = available;
    $("creditPanel").hidden = !enabled;
    if (!enabled) { confirming=false; message=""; balance=null; $("creditCode").value=""; return; }
    $("creditHelpTitle").textContent=t("激活、换机与充值帮助","Activation, device transfer and top-ups");
    $("creditHelpInstall").textContent=t("安装扩展后，关闭全局离线模式，输入订单中的 PRO- 激活码。激活后此处改为兑换充值码。","Install the pack, go online and enter the PRO- code from your order. The same field then accepts top-ups.");
    $("creditHelpMove").textContent=t("换机前保存激活码，在旧设备点「解绑本机」并确认。新设备安装扩展后用原码激活。旧设备丢失时请通过爱发电提供订单号，勿公开激活码。","Keep your code and confirm Unlink device on the old PC. Install the pack and reuse the original code on the new PC. Lost access? Contact the seller on Afdian with the order ID. Keep codes private.");
    $("creditHelpTrouble").textContent=t("兑换或翻译后余额未变化？先刷新余额，核对额度明细。提交状态不明时，请勿重复提交。","If the balance looks outdated, refresh and check activity before retrying a translation or redemption.");
    $("creditTitle").textContent = t("个人云端额度","Cloud credits");
    $("creditHint").textContent = t("本地功能永久使用。激活后一次赠送文本 10 万字、文档 5 万字，两台设备共享。余额用完可充值，不自动续费。",
      "Local tools are permanent. Activation adds 100,000 text and 50,000 document characters once, shared by two devices. No automatic renewal.");
    $("creditTotals").hidden = $("creditHistory").hidden = $("creditDevices").hidden = !balance;
    $("creditHint").hidden=!!balance;
    if(!balance) {$("creditKind").value="all";expanded=false; $("creditRows").replaceChildren();}
    if (balance) {
      const fmt = n => n.toLocaleString("en-US");
      for (const [kind,label,max] of [["text",t("大模型文本","LLM text"),10000],["doc",t("文档翻译","Documents"),20000]]) {
        const warning=$(kind+"CreditWarning");
        const left=balance[kind];
        warning.textContent=left===0 ? t("余额已用完，可兑换对应充值码。","No credits left. Redeem a matching top-up.")
          : balance[kind+"Today"]>=max ? t("今日已达上限，北京时间零点恢复。","Daily limit reached. Resets at midnight in China.")
          : left<= (kind==="text"?10000:5000) ? t("余额较低，请留意剩余字数。","Credits running low.") : "";
        warning.hidden=!warning.textContent;
        $(kind+"CreditName").textContent=label;
        $(kind+"CreditLeft").textContent=fmt(balance[kind])+t(" 字"," chars");
        $(kind+"CreditDaily").textContent=t("今日可用 ","Available today ")+fmt(Math.min(balance[kind], Math.max(0,max-balance[kind+"Today"])))+t(" 字"," chars");
      }
      $("creditReset").textContent=t("每日限额在北京时间零点恢复，余额可跨日使用。","Daily limits reset at midnight in China. Your credits carry over.");
      $("creditDeviceTitle").textContent=t("已绑定设备","Linked devices")+" · "+balance.seats+" / 2";
      $("creditSeats").textContent=balance.seats===1?t("本机已绑定，还可绑定一台设备。","This device is linked. One more seat available."):t("本机与另一台设备共享额度。","Credits are shared with one other device.");
      renderHistory();
    }
    const field=$("creditCode");
    field.placeholder=balance?t("输入充值码","Enter a top-up code"):t("输入 PRO 激活码","Enter a PRO activation code");
    field.setAttribute("aria-label",field.placeholder);
    $("creditSubmit").textContent=balance?t("兑换","Redeem"):t("激活额度","Activate");
    $("creditRefresh").textContent=t("刷新余额","Refresh");
    $("creditRelease").hidden=!balance;
    $("creditRelease").textContent=confirming?t("确认解绑","Confirm unlink"):t("解绑本机","Unlink device");
    $("creditNote").textContent=busy?t("正在核对…","Checking…"):confirming?t("请先保存原激活码。解绑不会清空余额。","Keep the original code. Unlinking preserves your credits."):message;
    for (const item of $("creditPanel").querySelectorAll("input,button")) item.disabled=busy;
  }
  async function run(action) {
    if (!enabled || busy) return;
    if (action==="release" && !confirming) { confirming=true; render(); return; }
    const field=$("creditCode");
    if(action==="balance") expanded=false;
    const code=["activate","redeem"].includes(action)?field.value.trim():"";
    confirming=false; busy=true; message=""; render();
    try {
      const data=await Glossy.invoke("pro_credit",{action,code});
      if (!enabled) return;
      balance=action==="release"?null:data;
      if(action!=="balance") field.value="";
      if(action!=="balance") message=action==="release"?t("本机已解绑。","Device unlinked."):t("额度已更新。","Credits updated.");
    } catch(error) {
      if (String(error)==="credit.license") { balance=null; field.value=""; }
      message=explanation(error)||(balance && action==="balance" ? t("刷新失败，当前显示上次查询结果。","Refresh failed. Showing the last known balance.") : "")||t("暂时无法查询，请检查网络或稍后刷新。","Unable to check credits. Refresh later.");
    } finally { busy=false; render(); }
  }
  $("creditSubmit").onclick=()=>run(balance?"redeem":"activate");
  $("creditRefresh").onclick=()=>run("balance");
  $("creditRelease").onclick=()=>run("release");
  $("creditCode").onkeydown=e=>{ if(e.key==="Enter"&&!e.isComposing) $("creditSubmit").click(); };
  function open() {
    document.querySelector('[data-page="pro"]')?.click();
    requestAnimationFrame(()=>$("creditPanel").scrollIntoView({block:"nearest"}));
  }
  Glossy.credit={refreshHistory:()=>{if(enabled && balance)renderHistory();},render,explanation,open,refresh:()=>run("balance")};
})(window.Glossy);
