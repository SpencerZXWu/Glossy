// Keep ordinary release links usable without JS, storage or same-tab navigation.
const packageURL = /^https:\/\/github\.com\/SpencerZXWu\/Glossy\/releases\/download\/v(\d+\.\d+\.\d+)\/Glossy_\1_x64(?:-setup\.exe|_portable\.zip|_en-US\.msi)$/;
const pendingKey = "glossy.nextDownload";
const receipt = document.querySelector(".receipt");

if (!receipt) {
  document.querySelectorAll("a[href]").forEach(link => {
    if (!packageURL.test(link.href)) return;
    link.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      try {
        sessionStorage.setItem(pendingKey, link.href);
        location.assign("./support.html#download");
        event.preventDefault();
      } catch {
        // Fall through to the native GitHub download.
      }
    });
  });
} else {
  let pending;
  try {
    if (location.hash === "#download") pending = sessionStorage.getItem(pendingKey);
    sessionStorage.removeItem(pendingKey);
  } catch {
    // The sponsorship page also works as a standalone page.
  }
  const url = pending || history.state?.packageURL;
  if (packageURL.test(url)) {
    history.replaceState({ packageURL: url }, "", location.pathname);
    document.querySelector("#filename").textContent = url.split("/").pop();
    document.querySelector("#retry").href = url;
    receipt.hidden = false;
    if (pending) {
      // Keep the guide and retry link accessible even if GitHub is unreachable.
      const request = document.createElement("iframe");
      request.hidden = true;
      request.title = "下载安装包";
      request.src = url;
      document.body.append(request);
    } else {
      document.querySelector("#notice").textContent = "你选择的安装包";
    }
  }
}
