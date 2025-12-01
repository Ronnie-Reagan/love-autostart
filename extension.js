const vscode = require('vscode');
const { spawn } = require('child_process');

let lastProcess = null;
let autoEnabled = true;
let debugEnabled = false;
let statusBarItem;

function activate(context) {
    const config = vscode.workspace.getConfiguration('loveAuto');
    autoEnabled = config.get('enabled');
    debugEnabled = config.get('debug');

    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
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

    // Listen for save events
    vscode.workspace.onDidSaveTextDocument((doc) => {
        if (!autoEnabled) return;
        if (!doc.uri.fsPath.endsWith('.lua')) return;

        startLove();
    });
}

function updateStatusText() {
    const a = autoEnabled ? "Auto: ON" : "Auto: OFF";
    const d = debugEnabled ? "Debug: ON" : "Debug: OFF";
    statusBarItem.text = `$(heart) LÖVE | ${a} | ${d}`;
    statusBarItem.tooltip = "Click to toggle Auto Start";
    statusBarItem.command = "love.toggleAuto";
}

function startLove() {
    const workspace = vscode.workspace.workspaceFolders;
    if (!workspace) return;

    const project = workspace[0].uri.fsPath;

    const config = vscode.workspace.getConfiguration('loveAuto');
    const lovePath = config.get('lovePath');

    // Kill previous instance
    if (lastProcess && !lastProcess.killed) {
        lastProcess.kill();
    }

    const args = debugEnabled ? ['--console', project] : [project];

    lastProcess = spawn(lovePath, args, {
        cwd: project,
        detached: false,
        shell: true
    });

    if (debugEnabled) {
        // Print LÖVE output to VSCode output window
        const output = vscode.window.createOutputChannel("LÖVE Debug");
        lastProcess.stdout.on('data', data => output.append(data.toString()));
        lastProcess.stderr.on('data', data => output.append(data.toString()));
        output.show(true);
    }
}

function deactivate() {
    if (lastProcess && !lastProcess.killed) {
        lastProcess.kill();
    }
}

module.exports = { activate, deactivate };
