import {isMobile} from "../util/functions";
import {Dialog} from "../dialog";
import {fetchPost} from "../util/fetch";
import {setPosition} from "../util/setPosition";

type PublishAccessLevel = "public" | "protected" | "hidden" | "private" | "forbidden";
export const getPublishAccessOptionByLevel = (level: PublishAccessLevel) => {
    if (level == "protected") {
        return {
            iconHTML: `🔒`,
            comment: window.siyuan.languages.publishAccessProtectedComment, 
            visible: true,
            hasPassword: true,
            disable: false,
        }
    } else if (level == "hidden") {
        return {
            iconHTML: `👻`,
            comment: window.siyuan.languages.publishAccessHiddenComment,
            visible: false,
            hasPassword: false,
            disable: false,
        }
    } else if (level == "private") {
        return {
            iconHTML: `🤫`,
            comment: window.siyuan.languages.publishAccessPrivateComment,
            visible: false,
            hasPassword: true,
            disable: false,
        }
    } else if (level == "forbidden") {
        return {
            iconHTML: `🚫`,
            comment: window.siyuan.languages.publishAccessForbiddenComment,
            visible: false,
            hasPassword: false,
            disable: true,
        }
    } else {
        return {
            iconHTML: `🌐`,
            comment: window.siyuan.languages.publishAccessPublicComment,
            visible: true,
            hasPassword: false,
            disable: false,
        }
    }
}

export const getPublishAccessLevel = (visible: boolean, password: string, disable: boolean): PublishAccessLevel => {
    if (disable) {
        return "forbidden";
    }
    if (visible) {
        if (password) {
            return "protected";
        } else {
            return "public";
        }
    } else {
        if (password) {
            return "private";
        } else {
            return "hidden";
        }
    }
}

export const getPublishAccessOption = (visible: boolean, password: string, disable: boolean) => {
    return getPublishAccessOptionByLevel(getPublishAccessLevel(visible, password, disable));
}

export const openPublishAccessDialog = (id: string, position: IPosition, callback?: (access: { id: string, visible: boolean, password: string, disable: boolean, groups: string[], iconHTML: string }) => void) => {
    const dialog = new Dialog({
        disableAnimation: true,
        transparent: true,
        hideCloseIcon: true,
        width: isMobile() ? "80vw" : "280px",
        height: "auto",
        content: `<div class="publish-access-dialog">
    <div class="publish-access-dialog__selector" style="display: flex;">
        <button class="publish-access-dialog__selector-item emojis__item ariaLabel" data-position="north" data-level="public" aria-label="${window.siyuan.languages.publishAccessPublic}">${getPublishAccessOptionByLevel("public").iconHTML}</button>
        <button class="publish-access-dialog__selector-item emojis__item ariaLabel" data-position="north" data-level="protected" aria-label="${window.siyuan.languages.publishAccessProtected}">${getPublishAccessOptionByLevel("protected").iconHTML}</button>
        <button class="publish-access-dialog__selector-item emojis__item ariaLabel" data-position="north" data-level="hidden" aria-label="${window.siyuan.languages.publishAccessHidden}">${getPublishAccessOptionByLevel("hidden").iconHTML}</button>
        <button class="publish-access-dialog__selector-item emojis__item ariaLabel" data-position="north" data-level="private" aria-label="${window.siyuan.languages.publishAccessPrivate}">${getPublishAccessOptionByLevel("private").iconHTML}</button>
        <button class="publish-access-dialog__selector-item emojis__item ariaLabel" data-position="north" data-level="forbidden" aria-label="${window.siyuan.languages.publishAccessForbidden}">${getPublishAccessOptionByLevel("forbidden").iconHTML}</button>
        <span class="fn__flex-1"></span>
        <button class="publish-access-dialog__confirm b3-button b3-button--text">${window.siyuan.languages.confirm}</button>
    </div>
    <div class="fn__hr"></div>
    <div>
        <div class="publish-access-dialog__comment" style="text-align:center; margin-left:8px; margin-right:8px; word-wrap:break-word;">公开可见</div>
        <div class="fn__hr"></div>
    </div>
    <div class="publish-access-dialog__password">
        <label class="b3-form__icon fn__flex-1" style="overflow:initial; display:block; justify-content:center; margin-left: 8px; margin-right: 8px;">
            <svg class="b3-form__icon-icon" style="align-self:center"><use xlink:href="#iconKey"></use></svg>
            <input class="b3-form__icon-input b3-text-field fn__block" placeholder="${window.siyuan.languages.password}">
        </label>
        <div class="fn__hr"></div>
    </div>
    <div class="publish-access-dialog__groups" style="margin: 8px;">
        <div class="b3-label__text" style="margin-bottom: 4px;">允许访问的组（留空表示所有已认证用户）：</div>
        <div class="publish-access-dialog__groups-list" style="max-height: 150px; overflow-y: auto;"></div>
        <input class="b3-text-field fn__block" style="margin-top: 8px;" placeholder="组名（逗号分隔）" data-groups-input>
    </div>
</div>`
    });
    dialog.element.querySelector(".b3-dialog__container").setAttribute("data-menu", "true");
    const dialogElement = dialog.element.querySelector(".b3-dialog") as HTMLElement;
    dialogElement.style.justifyContent = "inherit";
    dialogElement.style.alignItems = "flex-start";
    setPosition(dialog.element.querySelector(".b3-dialog__container"), position.x, position.y, position.h, position.w);
    
    // 获取分组列表
    fetchPost("/api/setting/getPublishGroups", {}, (groupsResponse) => {
        if (groupsResponse.code === 0) {
            const availableGroups = groupsResponse.data || [];
            updateGroupsInDialog(dialog.element, availableGroups);
        }
    });
    
    fetchPost("/api/filetree/getPublishAccess", {
        ids: [id],
    }, (response) => {
        response.data.publishAccess.forEach((item: { id: string, visible: boolean, password: string, disable: boolean, groups?: string[] }) => { 
            if (id == item.id) {
                setPublishAccessInDialog(dialog.element, {
                    visible: item.visible,
                    password: item.password,
                    disable: item.disable,
                    groups: item.groups || [],
                })
            }
        });
    });

    dialog.element.querySelectorAll(".publish-access-dialog__selector-item").forEach((element: HTMLElement) => {
        element.addEventListener("click", () => {
            setPublishAccessLevelInDialog(dialog.element, (element.getAttribute("data-level") as PublishAccessLevel));
        });
    })
    
    dialog.element.querySelector(".publish-access-dialog__confirm").addEventListener("click", () => { 
        const element = dialog.element.querySelector(".publish-access-dialog__selector-item.emojis__item--current");
        if (!element) {
            return;
        }
        const password = (dialog.element.querySelector(".publish-access-dialog__password input") as HTMLInputElement).value.trim();
        const groupsInput = dialog.element.querySelector("[data-groups-input]") as HTMLInputElement;
        const groupsStr = groupsInput ? groupsInput.value.trim() : "";
        const groups = groupsStr ? groupsStr.split(',').map(g => g.trim()).filter(g => g) : [];
        
        let accessOption = getPublishAccessOptionByLevel(element.getAttribute("data-level") as PublishAccessLevel);
        accessOption = getPublishAccessOption(accessOption.visible, accessOption.hasPassword ? password : "", accessOption.disable)
        callback({
            id,
            visible: accessOption.visible,
            password: accessOption.hasPassword ? password : "",
            disable: accessOption.disable,
            groups: groups,
            iconHTML: accessOption.iconHTML
        });
        dialog.destroy();
    });
};

const updateGroupsInDialog = (dialogElement: HTMLElement, groups: any[]) => {
    const groupsList = dialogElement.querySelector(".publish-access-dialog__groups-list");
    if (!groupsList || !groups || groups.length === 0) {
        if (groupsList) {
            groupsList.innerHTML = '<div class="b3-label__text">暂无分组</div>';
        }
        return;
    }
    
    groupsList.innerHTML = groups.map(group => `
        <label class="fn__flex b3-label" style="margin: 4px 0;">
            <input type="checkbox" data-group-name="${group.name}" style="margin-right: 8px;">
            <span class="fn__flex-1">${group.name || ''}</span>
            ${group.description ? `<span class="b3-label__text">${group.description}</span>` : ''}
        </label>
    `).join('');
    
    // 绑定复选框事件，更新输入框
    const groupsInput = dialogElement.querySelector("[data-groups-input]") as HTMLInputElement;
    if (groupsInput) {
        groupsList.querySelectorAll('input[type="checkbox"]').forEach((checkbox: HTMLInputElement) => {
            checkbox.addEventListener('change', () => {
                const checkedGroups = Array.from(groupsList.querySelectorAll('input[type="checkbox"]:checked'))
                    .map(cb => (cb as HTMLInputElement).dataset.groupName)
                    .filter(name => name);
                groupsInput.value = checkedGroups.join(', ');
            });
        });
    }
};

const setPublishAccessLevelInDialog = (dialogElement: HTMLElement, accessLevel: PublishAccessLevel) => {
    const accessOption = getPublishAccessOptionByLevel(accessLevel);
    dialogElement.querySelectorAll(".publish-access-dialog__selector-item").forEach((element: HTMLElement) => {
        element.classList.toggle("emojis__item--current", element.getAttribute("data-level") == accessLevel);
    });
    dialogElement.querySelector(".publish-access-dialog__comment").innerHTML = accessOption.comment;
    dialogElement.querySelector(".publish-access-dialog__password").classList.toggle("fn__none", !accessOption.hasPassword);
};

const setPublishAccessInDialog = (dialogElement: HTMLElement, access: { visible: boolean, password: string, disable: boolean, groups?: string[] }) => {
    const accessLevel = getPublishAccessLevel(access.visible, access.password, access.disable);
    setPublishAccessLevelInDialog(dialogElement, accessLevel);
    (dialogElement.querySelector(".publish-access-dialog__password input") as HTMLInputElement).value = access.password;
    
    // 设置组
    const groupsInput = dialogElement.querySelector("[data-groups-input]") as HTMLInputElement;
    if (groupsInput && access.groups) {
        groupsInput.value = access.groups.join(', ');
        // 更新复选框状态
        access.groups.forEach(groupName => {
            const checkbox = dialogElement.querySelector(`input[data-group-name="${groupName}"]`) as HTMLInputElement;
            if (checkbox) {
                checkbox.checked = true;
            }
        });
    }
};