window.__ModuleLoader__.load({
	id: "dsh-session-delete",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

		function apply(ctx) {
			if (typeof document === "undefined" || document.body === null) return;

			/* ---- 样式：自挂 <style data-plugin="dsh-session-delete">，随插件卸载移除 ---- */
			var styleTag = document.createElement("style");
			styleTag.setAttribute("data-plugin", "dsh-session-delete");
			styleTag.textContent = [
				".sesdel-overlay{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;}",
				".sesdel-modal{min-width:340px;max-width:460px;background:var(--dsw-alias-button-elevated-fill,#fff);color:var(--dsw-alias-label-primary,#1a1a1a);border:1px solid var(--dsw-alias-border-l,rgba(0,0,0,.08));border-radius:12px;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.28);}",
				".sesdel-title{font-size:16px;font-weight:600;margin:0 0 8px;}",
				".sesdel-body{font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,#555);margin:0;white-space:pre-wrap;word-break:break-all;}",
				".sesdel-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary,#d92d20);margin:8px 0 0;white-space:pre-wrap;}",
				".sesdel-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:18px;}",
				".sesdel-btn{min-width:76px;height:30px;padding:0 12px;border-radius:8px;font-size:13px;cursor:pointer;border:1px solid var(--dsw-alias-border-l,rgba(9,9,11,.2));background:transparent;color:inherit;}",
				".sesdel-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.05));}",
				".sesdel-btn-primary{background:var(--dsw-alias-state-business-primary,#2f6fed);border-color:transparent;color:var(--dsw-alias-label-primary-inverted,#fff);}",
				".sesdel-btn-primary.sesdel-danger{background:var(--dsw-alias-state-error-primary,#d92d20);}",
				".sesdel-btn-primary:disabled{opacity:.55;cursor:default;}"
			].join("\n");
			document.head.appendChild(styleTag);

			/* ---- 语言（跟随 GUI locale；默认中文） ---- */
			var lang = "zh";
			var locale = ctx.locale;
			try {
				var snap = locale !== undefined && typeof locale.getLocale === "function" ? locale.getLocale() : undefined;
				var lid = typeof snap === "string" ? snap : (snap !== null && snap !== undefined && typeof snap.id === "string" ? snap.id : "");
				if (lid.toLowerCase().indexOf("en") === 0) lang = "en";
			} catch (e) {}

			var DICT = {
				zh: {
					deleteSession: "删除会话", deleteAll: "删除全部会话",
					delTitle: "删除会话",
					delBody: function (t) { return "将永久删除会话“" + t + "”及其子代理和旁支对话的本地历史。相关任务会停止，删除后无法恢复。"; },



					delAllTitle: "删除全部会话",
					delAllBody: function (l, n) { return "将永久删除工作区“" + l + "”下全部 " + n + " 个会话（含已归档）的本地记录，不可恢复。跳过已打开的主会话。删除范围包括关联子代理和旁支对话，相关任务会停止。"; },
					delAllBody0: function (l) { return "将永久删除工作区“" + l + "”下全部会话（含已归档）的本地记录，不可恢复。跳过已打开的主会话。删除范围包括关联子代理和旁支对话，相关任务会停止。"; },
					cancel: "取消", ok: "好的", busy: "处理中…",
					errLive: "其他进程正在使用该会话，请关闭后重试。",
					errMissing: "未找到该会话的持久化记录（可能从未写入磁盘）。",

					errRm: "删除会话失败。",
					errNetwork: "请求失败（服务不可达）。",
					errUnknown: "操作失败。",

					delAllResult: function (d, lv, f) { return "已删除 " + d + " 个" + (lv > 0 ? "，跳过运行中 " + lv + " 个" : "") + (f > 0 ? "，失败 " + f + " 个" : "") + "。"; }
				},
				en: {
					deleteSession: "Delete Session", deleteAll: "Delete All Sessions",
					delTitle: "Delete session",
					delBody: function (t) { return "Stop related tasks and permanently delete subagent, side conversation and local session history for “" + t + "”. This cannot be undone."; },



					delAllTitle: "Delete all sessions",
					delAllBody: function (l, n) { return "Permanently delete all " + n + " sessions (archived included) in workspace “" + l + "”. Open roots are skipped. Associated subagents and side conversations will be stopped and deleted. This cannot be undone."; },
					delAllBody0: function (l) { return "Permanently delete all sessions (archived included) in workspace “" + l + "”. Open roots are skipped. Associated subagents and side conversations will be stopped and deleted. This cannot be undone."; },
					cancel: "Cancel", ok: "OK", busy: "Working…",
					errLive: "Another process holds this session. Close it and retry.",
					errMissing: "No persisted record found for this session.",

					errRm: "Failed to remove session files.",
					errNetwork: "Request failed (service unreachable).",
					errUnknown: "Operation failed.",

					delAllResult: function (d, lv, f) { return "Deleted " + d + "." + (lv > 0 ? " Skipped running: " + lv + "." : "") + (f > 0 ? " Failed: " + f + "." : ""); }
				}
			};
			var L = DICT[lang];
			var openModalClose = null;
			for (const target of ['session', 'sessionHeader']) {
				ctx.effect(() => ctx.contextMenus.register({
					id: 'dsh-session-delete.' + target, target, order: 700,
					resolve: ({sessionId, displayTitle}) => !sessionId ? [] : [{
						id: 'delete', label: L.deleteSession, icon: {key: 'workspace.delete'},
						danger: true, afterContent: true, separatorBefore: target === 'sessionHeader',
						run: () => confirmDeleteSession({id: sessionId, title: displayTitle || sessionId})
					}]
				}), 'Delete session in ' + target);
			}
			ctx.effect(() => ctx.contextMenus.register({
				id: 'dsh-session-delete.workspace', target: 'workspace', order: 290,
				resolve: ({workspaceId, displayTitle}) => !workspaceId ? [] : [{
					id: 'deleteAll', label: L.deleteAll, icon: {key: 'workspace.delete'}, danger: true,
					run: () => confirmDeleteAll({workspaceId, label: displayTitle || workspaceId})
				}]
			}), 'Delete workspace sessions');

			async function callApi(path, body) {
				var r;
				try {
					r = await fetch(path, {
						method: "POST",
						headers: { "content-type": "application/json", "x-dsh-session-delete": "1" },
						body: JSON.stringify(body)
					});
				} catch (e) {
					return null;
				}
				try {
					return await r.json();
				} catch (e) {
					return null;
				}
			}

			function workspaceCounts(workspaceId) {
				try {
					var ws = ctx.workspaces;
					if (ws === undefined || ws.list === undefined || typeof ws.list.getSnapshot !== "function") return null;
					var snap = ws.list.getSnapshot();
					var item = snap !== null && snap !== undefined && Array.isArray(snap.items)
						? snap.items.find(function (w) { return w.workspaceId === workspaceId; })
						: undefined;
					if (item === undefined || !Array.isArray(item.sessionIds)) return null;
					var archived = new Set(Array.isArray(snap.archivedSessionIds) ? snap.archivedSessionIds : []);
					var unarchived = 0;
					for (var i = 0; i < item.sessionIds.length; i++) {
						if (!archived.has(item.sessionIds[i])) unarchived += 1;
					}
					return { total: item.sessionIds.length, unarchived: unarchived };
				} catch (e) {
					return null;
				}
			}

			function openConfirm(cfg) {
				if (openModalClose !== null) openModalClose();
				var overlay = document.createElement("div");
				overlay.className = "sesdel-overlay";
				var modal = document.createElement("div");
				modal.className = "sesdel-modal";
				modal.setAttribute("role", "dialog");
				modal.setAttribute("aria-modal", "true");
				var title = document.createElement("div");
				title.className = "sesdel-title";
				title.textContent = cfg.title;
				var body = document.createElement("div");
				body.className = "sesdel-body";
				body.textContent = cfg.body;
				var err = document.createElement("div");
				err.className = "sesdel-error";
				err.setAttribute("role", "alert");
				var footer = document.createElement("div");
				footer.className = "sesdel-footer";
				var btnCancel = document.createElement("button");
				btnCancel.type = "button";
				btnCancel.className = "sesdel-btn";
				btnCancel.textContent = L.cancel;
				var btnOk = document.createElement("button");
				btnOk.type = "button";
				btnOk.className = "sesdel-btn sesdel-btn-primary" + (cfg.danger ? " sesdel-danger" : "");
				btnOk.textContent = cfg.confirm;
				footer.appendChild(btnCancel);
				footer.appendChild(btnOk);
				modal.appendChild(title);
				modal.appendChild(body);
				modal.appendChild(err);
				modal.appendChild(footer);
				overlay.appendChild(modal);
				function close() {
					document.removeEventListener("keydown", onKey);
					if (overlay.parentNode !== null) overlay.parentNode.removeChild(overlay);
					if (openModalClose === close) openModalClose = null;
				}
				function onKey(e) {
					if (e.key === "Escape") close();
				}
				overlay.addEventListener("click", function (e) {
					if (e.target === overlay) close();
				});
				document.addEventListener("keydown", onKey);
				btnCancel.addEventListener("click", close);
				btnOk.addEventListener("click", async function () {
					btnOk.disabled = true;
					btnOk.textContent = L.busy;
					err.textContent = "";
					try {
						var outcome = await cfg.run();
						if (typeof outcome === "string" && outcome !== "") {
							err.textContent = outcome;
							btnOk.disabled = false;
							btnOk.textContent = cfg.confirm;
							return;
						}
						if (outcome !== null && typeof outcome === "object" && typeof outcome.done === "string") {
							body.textContent = outcome.done;
							while (footer.firstChild !== null) footer.removeChild(footer.firstChild);
							var okBtn = document.createElement("button");
							okBtn.type = "button";
							okBtn.className = "sesdel-btn sesdel-btn-primary";
							okBtn.textContent = L.ok;
							okBtn.addEventListener("click", close);
							footer.appendChild(okBtn);
							okBtn.focus();
							return;
						}
						close();
					} catch (e2) {
						err.textContent = e2 !== null && e2 !== undefined && e2.message ? String(e2.message) : String(e2);
						btnOk.disabled = false;
						btnOk.textContent = cfg.confirm;
					}
				});
				openModalClose = close;
				document.body.appendChild(overlay);
				btnCancel.focus();
			}

			function errorText(res) {
				if (res === null || res === undefined) return L.errNetwork;
				if (res.code === "live") return L.errLive;
				if (res.code === "missing") return L.errMissing;

				if (res.code === "run-error") return L.errRm + (res.detail ? "\n" + String(res.detail).slice(0, 300) : "");
				return L.errUnknown + (res.code ? " (" + String(res.code) + ")" : "");
			}

			function confirmDeleteSession(row) {
				openConfirm({
					title: L.delTitle,
					body: L.delBody(row.title) + (row.title === row.id ? '' : '\nID: ' + row.id),
					confirm: L.deleteSession,
					danger: true,
					run: async function () {
						var res = await callApi("/dsh-session-delete/delete", { sessionId: row.id });
						if (res !== null && res !== undefined && res.ok) return null;
						return errorText(res);
					}
				});
			}

			function confirmDeleteAll(row) {
				var c = workspaceCounts(row.workspaceId);
				openConfirm({
					title: L.delAllTitle,
					body: c === null ? L.delAllBody0(row.label) : L.delAllBody(row.label, c.total),
					confirm: L.deleteAll,
					danger: true,
					run: async function () {
						var res = await callApi("/dsh-session-delete/delete-all", { workspaceId: row.workspaceId });
						if (res === null || res === undefined || !res.ok) return errorText(res);
						return { done: L.delAllResult(res.deleted, res.live, (res.failed || []).length) };
					}
				});
			}

			console.log("[dsh-session-delete] client ready, lang=" + lang);

			ctx.effect(function () {
				return function () {
					if (openModalClose !== null) openModalClose();
					if (styleTag.parentNode !== null) styleTag.parentNode.removeChild(styleTag);
				};
			}, "dsh-session-delete client cleanup");
		}

		exports.inject = ['contextMenus', 'locale', 'workspaces'];
		exports.apply = apply;
		return module.exports;
	}
});
