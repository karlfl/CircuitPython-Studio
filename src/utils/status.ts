import * as vscode from 'vscode';

export async function showBusy<T>(
    text: string,
    action: () => Promise<T>
): Promise<T> {

    const status =
        vscode.window.setStatusBarMessage(
            `$(sync~spin) ${text}`
        );

    try {
        return await action();
    }
    finally {
        status.dispose();
    }
}
