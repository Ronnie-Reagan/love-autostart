const vscode = require('vscode');
const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');

let lastProcess = null;
let autoEnabled = true;
let debugEnabled = false;
let statusBarItem;
let debugChannel = vscode.window.createOutputChannel("LÖVE Debug");

function activate(context) {
    const config = vscode.workspace.getConfiguration('loveAuto');
    autoEnabled = config.get('enabled', true);
    debugEnabled = config.get('debug', false);

    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBarItem.command = "love.toggleAuto";
    updateStatusText();
    statusBarItem.show();

    context.subscriptions.push(
        vscode.commands.registerCommand('love.toggleAuto', () => {
            autoEnabled = !autoEnabled;
            config.update('enabled', autoEnabled, true);
            updateStatusText();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('love.toggleDebug', () => {
            debugEnabled = !debugEnabled;
            config.update('debug', debugEnabled, true);
            updateStatusText();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('love.start', () => {
            startLove();
        })
    );

    vscode.workspace.onDidSaveTextDocument((doc) => {
        if (!autoEnabled) return;
        if (!doc || !doc.uri || !doc.uri.fsPath.endsWith('.lua')) return;
        startLove();
    });
}

function updateStatusText() {
    const a = autoEnabled ? "Auto: ON" : "Auto: OFF";
    const d = debugEnabled ? "Debug: ON" : "Debug: OFF";
    statusBarItem.text = `$(heart) LÖVE | ${a} | ${d}`;
    statusBarItem.tooltip = "Click to toggle Auto-Start. Use palette for Debug toggle.";
}

function killProcess(proc) {
    if (!proc) return;

    if (process.platform === 'win32') {
        exec(`taskkill /F /T /PID ${proc.pid}`, () => {});
    } else {
        try { proc.kill('SIGKILL'); } catch (_) {}
    }
}

function resolveLovePath() {
    const config = vscode.workspace.getConfiguration('loveAuto');
    let lovePath = config.get('lovePath', '');

    if (!lovePath) {
        throw new Error(
            "loveAuto.lovePath is not set.\n" +
            "Set it to a valid executable:\n\n" +
            "Example:\nC:\\\\Program Files\\\\LOVE\\\\love.exe\n" +
            "Or for debug output:\nC:\\\\Program Files\\\\LOVE\\\\lovec.exe"
        );
    }

    // Remove quotes if present
    lovePath = lovePath.replace(/^"(.*)"$/, "$1");

    // Verify existence
    if (!fs.existsSync(lovePath)) {
        throw new Error(
            `LOVE executable not found at:\n${lovePath}\n\n` +
            `Fix: Edit loveAuto.lovePath in settings.json`
        );
    }

    // Disallow folder paths
    if (fs.lstatSync(lovePath).isDirectory()) {
        throw new Error(
            `Path is a directory, not an executable:\n${lovePath}\n\n` +
            `You MUST point to love.exe or lovec.exe directly.\n` +
            `Example:\nC:\\\\Program Files\\\\LOVE\\\\love.exe`
        );
    }

    // Debug requires console-capable version
    if (debugEnabled && process.platform === 'win32') {
        const folder = path.dirname(lovePath);
        const lovec = path.join(folder, "lovec.exe");

        if (fs.existsSync(lovec)) {
            lovePath = lovec;
        }
    }

    return lovePath;
}

function startLove() {
    const workspace = vscode.workspace.workspaceFolders;
    if (!workspace) {
        vscode.window.showErrorMessage("No workspace folder open.");
        return;
    }

    const projectPath = workspace[0].uri.fsPath;

    let lovePath;
    try {
        lovePath = resolveLovePath(); // Validated
    } catch (err) {
        vscode.window.showErrorMessage(err.message);
        return;
    }

    if (lastProcess) killProcess(lastProcess);

    const args = debugEnabled ? ["--console", projectPath] : [projectPath];

    let spawnOptions = {
        cwd: projectPath,
        shell: false,
        windowsHide: false
    };

    try {
        lastProcess = spawn(lovePath, args, spawnOptions);
    } catch (err) {
        vscode.window.showErrorMessage("Failed to start LÖVE: " + err.message);
        return;
    }

    if (debugEnabled) {
        debugChannel.clear();
        lastProcess.stdout.on('data', d => debugChannel.append(d.toString()));
        lastProcess.stderr.on('data', d => debugChannel.append(d.toString()));
        debugChannel.show(true);
    }

    lastProcess.on('error', err => {
        vscode.window.showErrorMessage("LÖVE error: " + err.message);
    });

    lastProcess.on('exit', code => {
        if (debugEnabled)
            debugChannel.appendLine(`LÖVE exited with code: ${code}`);
    });
}

function deactivate() {
    killProcess(lastProcess);
}

module.exports = { activate, deactivate };
