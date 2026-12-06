// Pattern for a new action route in backend/src/routes/<resource>.js.
// Copy the shape, not the names. preveriId, SKRBNIK and router already exist in izposoje.js.

// POST /api/izposoje/:id/<akcija>  { polje }
router.post(
  '/:id/<akcija>',
  zahtevajPrijavo,                // or SKRBNIK for staff-only actions
  preveriId,
  body('polje').isString().trim().isLength({ min: 1, max: 500 }).withMessage('Sporočilo za uporabnika'),
  preveriVnos,                    // returns 400 NEVELJAVEN_VNOS with all messages
  async (req, res) => {
    const { id, polje } = matchedData(req);
    // ownership/role rules are checked in the service, so pass the whole user
    res.json(await akcija(id, req.session.uporabnik, polje));
  }
);
