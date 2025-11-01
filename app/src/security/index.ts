// 禁用复制和右键菜单的安全控制模块
export const disableCopy = (element: HTMLElement) => {
    // 阻止复制
    element.addEventListener('copy', (e) => {
        e.preventDefault();
        return false;
    });

    // 阻止剪切
    element.addEventListener('cut', (e) => {
        e.preventDefault();
        return false;
    });

    // 阻止粘贴
    element.addEventListener('paste', (e) => {
        e.preventDefault();
        return false;
    });

    // 禁用选择
    element.style.userSelect = 'none';
    element.style.webkitUserSelect = 'none';
    (element.style as any).msUserSelect = 'none';
    (element.style as any).MozUserSelect = 'none';
};

// 阻止右键菜单
export const preventContextMenu = (element: HTMLElement) => {
    element.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        return false;
    });
};

// 禁用键盘快捷键
export const preventKeyboardShortcuts = (element: HTMLElement) => {
    element.addEventListener('keydown', (e) => {
        // 阻止常见的复制快捷键
        if ((e.ctrlKey || e.metaKey) && 
            (e.key === 'c' || e.key === 'C' || 
             e.key === 'x' || e.key === 'X' ||
             e.key === 'v' || e.key === 'V')) {
            e.preventDefault();
            return false;
        }
    });
};

// 导出安全控制函数
export const applySecurityControls = (element: HTMLElement) => {
    disableCopy(element);
    preventContextMenu(element);
    preventKeyboardShortcuts(element);
};