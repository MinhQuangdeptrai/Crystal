// One process tree per Crystal invocation. Kill all descendants on owner or launcher exit.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <wchar.h>

int wmain(int argc, wchar_t **argv) {
    if (argc < 3) return 125;
    HANDLE owner = OpenProcess(SYNCHRONIZE, FALSE, wcstoul(argv[1], NULL, 10));
    HANDLE job = CreateJobObjectW(NULL, NULL);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = {0};
    info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!owner || !job || !SetInformationJobObject(job, JobObjectExtendedLimitInformation, &info, sizeof info)
        || !AssignProcessToJobObject(job, GetCurrentProcess())) return 125;

    // Keep libuv's original escaping for the child. Skip our executable and numeric owner PID.
    wchar_t *cmd = GetCommandLineW();
    for (int i = 0; i < 2; i++) {
        int quoted = 0;
        while (*cmd && (quoted || (*cmd != L' ' && *cmd != L'\t'))) {
            if (*cmd == L'"') quoted = !quoted;
            cmd++;
        }
        while (*cmd == L' ' || *cmd == L'\t') cmd++;
    }
    STARTUPINFOW si = {0};
    si.cb = sizeof si;
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
    si.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
    si.hStdError = GetStdHandle(STD_ERROR_HANDLE);
    PROCESS_INFORMATION pi = {0};
    if (WaitForSingleObject(owner, 0) != WAIT_TIMEOUT ||
        !CreateProcessW(argv[2], cmd, NULL, NULL, TRUE, CREATE_NO_WINDOW, NULL, NULL, &si, &pi)) return 126;
    CloseHandle(pi.hThread);
    HANDLE handles[] = {owner, pi.hProcess};
    DWORD status = 125;
    if (WaitForMultipleObjects(2, handles, FALSE, INFINITE) == WAIT_OBJECT_0 + 1)
        GetExitCodeProcess(pi.hProcess, &status);
    // Non-inherited job handle closes with this process, including on TerminateProcess.
    return (int)status;
}
