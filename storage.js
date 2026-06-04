function save(key, value) {
    localStorage.setItem(
        key,
        JSON.stringify(value)
    );
}

function load(key, fallback = []) {
    const item = localStorage.getItem(key);

    if (item === null) {
        return fallback;
    }

    return JSON.parse(item);
}