import {fetchPost} from "../util/fetch";
import {hasClosestByTag} from "../protyle/util/hasClosest";

export const publish = {
    element: undefined as Element,
    genHTML: () => {
        return `
<!-- publish service -->
<label class="fn__flex b3-label">
    <div class="fn__flex-1">
        ${window.siyuan.languages.publishService}
        <div class="b3-label__text">${window.siyuan.languages.publishServiceTip}</div>
    </div>
    <span class="fn__space"></span>
    <input class="b3-switch fn__flex-center" id="publishEnable" type="checkbox"${window.siyuan.config.publish.enable ? " checked" : ""}/>
</label>

<div class="b3-label">
    <!-- publish service port -->
    <div class="fn__flex">
        <div class="fn__flex-1">
            ${window.siyuan.languages.publishServicePort}
            <div class="b3-label__text">${window.siyuan.languages.publishServicePortTip}</div>
        </div>
        <span class="fn__space"></span>
        <input class="b3-text-field fn__flex-center fn__size200" id="publishPort" type="number" min="0" max="65535" value="${window.siyuan.config.publish.port}">
    </div>

    <!-- publish service address list -->
    <div class="b3-label">
        <div class="fn__flex config__item">
            <div class="fn__flex-1">
                ${window.siyuan.languages.publishServiceAddresses}
                <div class="b3-label__text">${window.siyuan.languages.publishServiceAddressesTip}</div>
            </div>
            <div class="fn__space"></div>
        </div>
        <div class="b3-label" id="publishAddresses">
        </div>
    </div>
</div>

<div class="b3-label">
    <!-- publish service auth -->
    <label class="fn__flex">
        <div class="fn__flex-1">
            ${window.siyuan.languages.publishServiceAuth}
            <div class="b3-label__text">${window.siyuan.languages.publishServiceAuthTip}</div>
        </div>
        <span class="fn__space"></span>
        <input class="b3-switch fn__flex-center" id="publishAuthEnable" type="checkbox"${window.siyuan.config.publish.auth.enable ? " checked" : ""}/>
    </label>

    <!-- publish service auth accounts -->
    <div class="b3-label">
        <div class="fn__flex config__item">
            <div class="fn__flex-1">
                ${window.siyuan.languages.publishServiceAuthAccounts}
                <div class="b3-label__text">${window.siyuan.languages.publishServiceAuthAccountsTip}</div>
            </div>
            <div class="fn__space"></div>
            <button class="b3-button b3-button--outline fn__size200 fn__flex-center" id="publishAuthAccountAdd">
                <svg><use xlink:href="#iconAdd"></use></svg>${window.siyuan.languages.publishServiceAuthAccountAdd}
            </button>
        </div>
        <div class="fn__flex" id="publishAuthAccounts">
        </div>
    </div>
    
    <!-- publish service disable copy -->
    <label class="fn__flex b3-label">
        <div class="fn__flex-1">
            ${window.siyuan.languages.publishDisableCopy || "Disable Copy"}
            <div class="b3-label__text">${window.siyuan.languages.publishDisableCopyTip || "Prevent content copying in publish mode"}</div>
        </div>
        <span class="fn__space"></span>
        <input class="b3-switch fn__flex-center" id="publishDisableCopy" type="checkbox"${window.siyuan.config.publish.disableCopy ? " checked" : ""}/>
    </label>

    <!-- publish service groups -->
    <div class="b3-label">
        <div class="fn__flex config__item">
            <div class="fn__flex-1">
                分组管理
                <div class="b3-label__text">管理发布访问的用户分组</div>
            </div>
            <div class="fn__space"></div>
            <button class="b3-button b3-button--outline fn__size200 fn__flex-center" id="publishGroupAdd">
                <svg><use xlink:href="#iconAdd"></use></svg>添加分组
            </button>
        </div>
        <div class="b3-label" id="publishGroups">
        </div>
    </div>
</div>
`;
    },
    bindEvent: () => {
        const publishAuthAccountAdd = publish.element.querySelector<HTMLButtonElement>("#publishAuthAccountAdd");
        const publishGroupAdd = publish.element.querySelector<HTMLButtonElement>("#publishGroupAdd");

        /* add account */
        publishAuthAccountAdd.addEventListener("click", () => {
            window.siyuan.config.publish.auth.accounts.push({
                username: "",
                password: "",
                memo: "",
                groups: [],
                expireAt: 0,
            });
            publish._renderPublishAuthAccounts(publish.element);
        });

        /* add group */
        if (publishGroupAdd) {
            publishGroupAdd.addEventListener("click", () => {
                publish._addPublishGroup();
            });
        }

        /* input change */
        publish.element.querySelectorAll("input").forEach(item => {
            item.addEventListener("change", () => {
                publish._savePublish();
            });
        });

        publish._refreshPublish();
        publish._refreshGroups();
    },
    _refreshPublish: () => {
        fetchPost("/api/setting/getPublish", {}, publish._updatePublishConfig.bind(null, true));
    },
    _savePublish: (reloadAccounts = true) => {
        const publishEnable = publish.element.querySelector<HTMLInputElement>("#publishEnable");
        const publishPort = publish.element.querySelector<HTMLInputElement>("#publishPort");
        const publishAuthEnable = publish.element.querySelector<HTMLInputElement>("#publishAuthEnable");
        const publishDisableCopy = publish.element.querySelector<HTMLInputElement>("#publishDisableCopy");

        fetchPost("/api/setting/setPublish", {
            enable: publishEnable.checked,
            port: publishPort.valueAsNumber,
            auth: {
                enable: publishAuthEnable.checked,
                accounts: window.siyuan.config.publish.auth.accounts,
            } as Config.IPublishAuth,
            disableCopy: publishDisableCopy ? publishDisableCopy.checked : false,
        } as Config.IPublish, publish._updatePublishConfig.bind(null, reloadAccounts));
    },
    _updatePublishConfig: (
        reloadAccounts: boolean,
        response: IWebSocketData,
    ) => {
        if (response.code === 0) {
            window.siyuan.config.publish = response.data.publish;
            if (reloadAccounts) {
                publish._renderPublishAuthAccounts(publish.element);
            }
            publish._renderPublishAddressList(publish.element, response.data.port);
        } else {
            publish._renderPublishAddressList(publish.element, 0);
        }
    },
    _renderPublishAuthAccounts: (
        element: Element,
        accounts: Config.IPublishAuthAccount[] = window.siyuan.config.publish.auth.accounts,
    ) => {
        const publishAuthAccounts = element.querySelector<HTMLDivElement>("#publishAuthAccounts");
        publishAuthAccounts.innerHTML = `<ul class="fn__flex-1" style="margin-top: 16px">${
            accounts
                .map((account, index) => {
                    const groups = account.groups || [];
                    const expireAt = account.expireAt || 0;
                    const expireDate = expireAt > 0 ? new Date(expireAt).toISOString().slice(0, 16) : '';
                    const groupsText = groups.join(', ');
                    return `
                        <li class="b3-label--inner fn__flex-column" data-index="${index}" style="gap: 8px;">
                            <div class="fn__flex">
                                <input class="b3-text-field fn__block" data-name="username" value="${account.username}" placeholder="${window.siyuan.languages.userName}">
                                <span class="fn__space"></span>
                                <div class="b3-form__icona fn__block">
                                    <input class="b3-text-field fn__block b3-form__icona-input" type="password" data-name="password" value="${account.password}" placeholder="${window.siyuan.languages.password}">
                                    <svg class="b3-form__icona-icon" data-action="togglePassword"><use xlink:href="#iconEye"></use></svg>
                                </div>
                                <span class="fn__space"></span>
                                <input class="b3-text-field fn__block" data-name="memo" value="${account.memo}" placeholder="${window.siyuan.languages.memo}">
                                <span class="fn__space"></span>
                                <span data-action="remove" class="block__icon block__icon--show">
                                    <svg><use xlink:href="#iconTrashcan"></use></svg>
                                </span>
                            </div>
                            <div class="fn__flex">
                                <input class="b3-text-field fn__block" data-name="groups" value="${groupsText}" placeholder="组（逗号分隔）" title="用户所属的组列表，多个组用逗号分隔">
                                <span class="fn__space"></span>
                                <input class="b3-text-field fn__block" type="datetime-local" data-name="expireAt" value="${expireDate}" placeholder="访问截止时间" title="访问截止时间，留空表示永久有效">
                            </div>
                        </li>`;
                })
                .join("")
        }</ul>`;

        /* account field changed */
        publishAuthAccounts
            .querySelectorAll("input")
            .forEach(input => {
                input.addEventListener("change", () => {
                    const li = hasClosestByTag(input, "LI");
                    if (li) {
                        const index = parseInt(li.dataset.index);
                        const name = input.dataset.name;
                        const account = window.siyuan.config.publish.auth.accounts[index];
                        
                        if (name === 'groups') {
                            // 处理组列表（逗号分隔）
                            const groupsStr = (input as HTMLInputElement).value.trim();
                            account.groups = groupsStr ? groupsStr.split(',').map(g => g.trim()).filter(g => g) : [];
                        } else if (name === 'expireAt') {
                            // 处理截止时间
                            const expireDate = (input as HTMLInputElement).value;
                            if (expireDate) {
                                account.expireAt = new Date(expireDate).getTime();
                            } else {
                                account.expireAt = 0; // 永久有效
                            }
                        } else if (name === 'username' || name === 'password' || name === 'memo') {
                            // 原有字段
                            account[name] = (input as HTMLInputElement).value;
                        }
                        
                        publish._savePublish(false);
                    }
                });
            });

        /* delete account */
        publishAuthAccounts
            .querySelectorAll('.block__icon[data-action="remove"]')
            .forEach(remove => {
                remove.addEventListener("click", () => {
                    const li = hasClosestByTag(remove, "LI");
                    if (li) {
                        const index = parseInt(li.dataset.index);
                        window.siyuan.config.publish.auth.accounts.splice(index, 1);
                        publish._savePublish();
                    }
                });
            });

        /* Toggle the password display status */
        publishAuthAccounts
            .querySelectorAll('.b3-form__icona-icon[data-action="togglePassword"]')
            .forEach(togglePassword => {
                togglePassword.addEventListener("click", () => {
                    const isEye = togglePassword.firstElementChild.getAttribute("xlink:href") === "#iconEye";
                    togglePassword.firstElementChild.setAttribute("xlink:href", isEye ? "#iconEyeoff" : "#iconEye");
                    togglePassword.previousElementSibling.setAttribute("type", isEye ? "text" : "password");
                });
            });
    },
    _renderPublishAddressList: (
        element: Element,
        port: number,
    ) => {
        const publishAddresses = element.querySelector<HTMLDivElement>("#publishAddresses");
        if (port === 0) {
            publishAddresses.innerText = window.siyuan.languages.publishServiceNotStarted;
        } else {
            publishAddresses.innerHTML = `<ul class="b3-list b3-list--background fn__flex-1">${
                window.siyuan.config.localIPs
                    .filter(ip => !(ip.startsWith("[") && ip.endsWith("]")))
                    .map(ip => `<li><code class="fn__code">${ip}:${port}</code></li>`)
                    .join("")
            }${
                window.siyuan.config.localIPs
                    .filter(ip => (ip.startsWith("[") && ip.endsWith("]")))
                    .map(ip => `<li><code class="fn__code">${ip}:${port}</code></li>`)
                    .join("")
            }</ul>`;
        }
    },
    _refreshGroups: () => {
        fetchPost("/api/setting/getPublishGroups", {}, publish._updateGroups.bind(null));
    },
    _updateGroups: (response: IWebSocketData) => {
        if (response.code === 0) {
            publish._renderGroups(publish.element, response.data);
        }
    },
    _renderGroups: (element: Element, groups: any[]) => {
        const publishGroups = element.querySelector<HTMLDivElement>("#publishGroups");
        if (!publishGroups) return;

        if (!groups || groups.length === 0) {
            publishGroups.innerHTML = '<div class="b3-label__text">暂无分组</div>';
            return;
        }

        publishGroups.innerHTML = `<ul class="b3-list b3-list--background fn__flex-1">${
            groups.map((group, index) => `
                <li class="b3-list-item fn__flex" data-index="${index}">
                    <span class="fn__flex-1">${group.name || ''}</span>
                    <span class="fn__flex-1 b3-list-item__text">${group.description || ''}</span>
                    <span class="fn__space"></span>
                    <span data-action="remove" class="block__icon block__icon--show">
                        <svg><use xlink:href="#iconTrashcan"></use></svg>
                    </span>
                </li>
            `).join("")
        }</ul>`;

        /* delete group */
        publishGroups.querySelectorAll('.block__icon[data-action="remove"]').forEach(remove => {
            remove.addEventListener("click", () => {
                const li = hasClosestByTag(remove, "LI");
                if (li) {
                    const index = parseInt(li.dataset.index);
                    const group = groups[index];
                    if (group && group.name) {
                        fetchPost("/api/setting/removePublishGroup", { name: group.name }, () => {
                            publish._refreshGroups();
                        });
                    }
                }
            });
        });
    },
    _addPublishGroup: () => {
        const groupName = window.prompt("请输入组名:");
        if (!groupName || !groupName.trim()) {
            return;
        }
        const description = window.prompt("请输入组描述（可选）:") || "";
        
        fetchPost("/api/setting/setPublishGroup", {
            name: groupName.trim(),
            description: description.trim(),
            createdAt: Date.now(),
        }, () => {
            publish._refreshGroups();
        });
    },
};