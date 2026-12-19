let tasks = {};

export function init(taskList) {
    tasks = { ...taskList };
}

export function hasTask(taskName) {
    return Object.hasOwn(tasks, taskName);
}

export async function runTask(taskName, ...args) {
    return await tasks[taskName](...args);
}
