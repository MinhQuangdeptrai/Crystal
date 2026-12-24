function ConvertTo-GitParameter([AllowEmptyString()][string]$value) {
    return "'" + $value.Replace("'", "'\''") + "'"
}

function Preserve-GitConfigForDesktop {
    $count = 0
    if (-not [int]::TryParse($env:GIT_CONFIG_COUNT, [ref]$count) -or $count -le 0) { return }
    $entries = for ($index = 0; $index -lt $count; $index++) {
        $name = [Environment]::GetEnvironmentVariable("GIT_CONFIG_KEY_$index")
        $value = [Environment]::GetEnvironmentVariable("GIT_CONFIG_VALUE_$index")
        if ([string]::IsNullOrEmpty($name) -or $null -eq $value) {
            throw "Missing inherited Git configuration entry at index $index."
        }
        (ConvertTo-GitParameter $name) + '=' + (ConvertTo-GitParameter $value)
    }
    $env:GIT_CONFIG_PARAMETERS = (($entries -join ' ') + ' ' + $env:GIT_CONFIG_PARAMETERS).Trim()
    Remove-Item Env:GIT_CONFIG_COUNT
    for ($index = 0; $index -lt $count; $index++) {
        Remove-Item "Env:GIT_CONFIG_KEY_$index", "Env:GIT_CONFIG_VALUE_$index"
    }
}

function Set-IsolatedClaudeSession([string]$configDirectory) {
    $settingsFile = Join-Path $HOME '.claude\settings.json'
    if (-not (Test-Path -LiteralPath $settingsFile)) { return }
    $settings = Get-Content -LiteralPath $settingsFile -Raw | ConvertFrom-Json -AsHashtable
    if (-not $env:ANTHROPIC_BASE_URL -or -not $env:ANTHROPIC_AUTH_TOKEN -or
        $env:ANTHROPIC_BASE_URL -cne $settings.env.ANTHROPIC_BASE_URL -or
        $env:ANTHROPIC_AUTH_TOKEN -cne $settings.env.ANTHROPIC_AUTH_TOKEN) { return }

    $env:CLAUDE_CONFIG_DIR = (New-Item -ItemType Directory -Force $configDirectory).FullName
    foreach ($tier in 'HAIKU', 'SONNET', 'OPUS', 'FABLE') {
        $variable = 'ANTHROPIC_DEFAULT_' + $tier + '_MODEL'
        if ($settings.env[$variable]) {
            Set-Item -Path "Env:$variable" -Value $settings.env[$variable]
        }
    }
}
