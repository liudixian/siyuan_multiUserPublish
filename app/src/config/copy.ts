// 禁止复制功能的配置
export interface ICopyConfig {
    allowCopy: boolean;      // 是否允许复制
    allowContextMenu: boolean; // 是否允许右键菜单
}

export const copyConfig: ICopyConfig = {
    allowCopy: false,
    allowContextMenu: false
};

// 导出检查函数
export const isCopyEnabled = () => {
    return copyConfig.allowCopy;
};

// 导出设置函数
export const setCopyEnabled = (enabled: boolean) => {
    copyConfig.allowCopy = enabled;
    copyConfig.allowContextMenu = enabled;
};