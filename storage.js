function save(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

function load(key, fallback = []) {
    try {
        const item = localStorage.getItem(key);
        if (item === null) return fallback;
        const parsed = JSON.parse(item);
        return Array.isArray(parsed) ? parsed : fallback;
    } catch {
        return fallback;
    }
}

function loadJSON(key, fallback) {
    try {
        const item = localStorage.getItem(key);
        if (item === null) return fallback;
        return JSON.parse(item);
    } catch {
        return fallback;
    }
}