'use strict';

function createTree({ vscode, agents, experiments }) {
  const item = (label, description, children, expanded = false) => {
    const ti = new vscode.TreeItem(label, children?.length ? (expanded ? 2 : 1) : 0);
    ti.description = description;
    ti.children = children;
    return ti;
  };
  function ref(s, r) {
    const ti = item(
      r.name || r.path || r.module,
      r.name ? r.path + ':' + r.line : r.kind || r.type || String(r.files ?? ''),
    );
    if (r.path)
      ti.command = {
        command: 'crystal.brain.open',
        title: 'Open source',
        arguments: [s.folder.uri.toString(), r.path, r.line || 1],
      };
    if (r.hash) ti.tooltip = r.hash;
    return ti;
  }
  function inspector(s) {
    const entries = agents.map((agent) => {
      const a = s.agents[agent] || {};
      const e = a.event;
      const label = agent === 'claude' ? 'Claude Code' : 'Antigravity';
      // Versioned fixture results only. No vendor transcript access.
      const trial = experiments[agent];
      const experiment = item(
        'M3 experiment · v' + trial.version,
        trial.exact + '/' + trial.trials + ' exact via ' + (trial.mode === 'hook' ? 'hook' : 'MCP'),
      );
      experiment.tooltip =
        'Historical blinded fixture, initial and updated values. See M3_REPORT.md. ' +
        'A successful lookup alone does not verify model use in this conversation.';
      const children = [
        item(
          'Automatic hook · experimental',
          a.connection && !a.connection.mcpOnly
            ? (agent === 'claude' ? 'UserPromptSubmit' : 'PreInvocation') + ' · registered locally'
            : 'Off',
        ),
        item(
          'Agent-driven MCP',
          a.connection?.mcpOnly
            ? 'Read-only · explicit request'
            : a.connection?.fallback
              ? 'Advisory rule'
              : a.connection?.feedback
                ? 'Configured'
                : 'Off',
        ),
        item('Last lookup', e ? (e.mode === 'hook' ? 'Hook' : 'MCP') + ' · ' + e.status : 'None observed'),
        item('Context prepared', a.result?.items.length ? e.bytes + ' bytes' : 'No current preview'),
        item('Model use', 'Unverified for this session'),
        experiment,
      ];
      if (a.connection) {
        children.push(item('Proposal tool', a.connection.feedback ? 'Enabled' : 'Off'));
      }
      if (e) {
        children.push(
          item(
            e.mode === 'hook' ? 'Local hook result' : 'Local MCP result',
            e.status + ' · ' + e.bytes + ' bytes',
          ),
        );
        children.push(
          item('Last successful retrieval', a.success ? new Date(a.success).toLocaleString() : 'None'),
        );
        if (e.elapsedMs !== undefined) children.push(item('Retrieval time', e.elapsedMs + ' ms'));
        if (e.stale !== undefined)
          children.push(
            item('Stale records excluded', String(e.stale) + ' · ' + e.excluded + ' additional mismatches'),
          );
        for (const row of a.result?.items || []) {
          if (row.verified)
            children.push(
              item(
                row.kind + ' · ' + row.verified.slice(0, 90),
                'Reviewed',
                row.sources.map((p) => ref(s, { path: p })),
              ),
            );
          else children.push(ref(s, row));
        }
      }
      return item(
        label,
        a.error || (!a.connection ? 'Off' : e ? e.mode + ' · ' + e.status : 'Configured · no retrieval'),
        children,
      );
    });
    const manual = item('Manual retrieval', s.manual || 'Preview task context…');
    manual.command = {
      command: 'crystal.brain.manual',
      title: 'Preview Task Context for Manual Sharing',
      arguments: [s.folder.uri.toString()],
    };
    entries.unshift(manual);
    const pending = s.panel.notes.filter((n) => n.origin === 'agent' && n.status === 'proposal');
    entries.push(
      item(
        'Agent proposals',
        String(pending.length) + ' in latest records',
        pending.map((n) =>
          item(
            n.kind + ' · ' + n.body.slice(0, 90),
            'Needs review',
            n.sources.map((r) => ref(s, r)),
          ),
        ),
      ),
    );
    return item('Context Inspector', 'Local retrieval', entries);
  }
  function rows(s) {
    const p = s.panel;
    if (!p) return [item(s.error || (s.scanning ? 'Indexing' : 'Waiting for index'))];
    const { stats, meta } = p;
    const list = [
      item(
        s.error || (s.scanning ? 'Indexing' : meta ? 'Indexed' : 'Index cleared'),
        meta ? meta.branch + ' · ' + new Date(meta.updated).toLocaleString() : '',
      ),
      item(stats.files + ' files · ' + stats.symbols + ' symbols', stats.links + ' local references'),
      item(
        'Memory',
        stats.verified + ' verified · ' + stats.proposals + ' proposals · ' + stats.stale + ' stale',
      ),
    ];
    list.push(inspector(s));
    if (meta)
      list.push(
        item(
          'Last scan',
          meta.inspected +
            ' inspected · ' +
            meta.parsed +
            ' parsed · ' +
            meta.updatedFiles +
            ' updated · ' +
            meta.skipped +
            ' skipped · ' +
            meta.removed +
            ' removed · ' +
            meta.invalidated +
            ' invalidated',
        ),
      );
    if (s.share) list.push(item('MCP sharing enabled', 'Read-only'));
    const sourceRows = (arr) => arr.map((x) => ref(s, x));
    const note = (r) => {
      const ti = item(r.kind + ' · ' + r.body.slice(0, 90), r.status, sourceRows(r.sources));
      ti.tooltip = r.body + '\n' + r.origin + ' · ' + new Date(r.updated).toLocaleString();
      return ti;
    };
    if (s.results)
      list.push(
        item(
          'Task context',
          s.results.truncated ? 'Limited by size' : 'Indexed snapshot',
          s.results.items.map((r) => (r.sources ? note(r) : ref(s, r))),
          true,
        ),
      );
    list.push(
      item('Files', 'First 40', sourceRows(p.files)),
      item('Symbols', 'First 40', sourceRows(p.symbols)),
      item('Modules and entry points', 'Directory groups and declarations', sourceRows(p.overview)),
      item(
        'Architecture and conventions',
        '',
        p.notes.filter((r) => ['architecture', 'convention'].includes(r.kind)).map(note),
      ),
      item('Technical decisions', '', p.notes.filter((r) => r.kind === 'decision').map(note)),
      item(
        'Tasks, issues and tests',
        '',
        p.notes.filter((r) => !['decision', 'architecture', 'convention'].includes(r.kind)).map(note),
      ),
      item('Needs review', '', p.notes.filter((r) => r.status !== 'verified').map(note)),
    );
    return list;
  }
  return { item, ref, rows, inspector };
}

module.exports = { createTree };
