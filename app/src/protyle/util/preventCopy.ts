import {isCopyEnabled} from "../../config/copy";

export const preventCopy = (event: ClipboardEvent) => {
    if (!isCopyEnabled()) {
        event.preventDefault();
        return false;
    }
    return true;
};

// 其他现有代码保持不变